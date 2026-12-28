import * as THREE from 'three'
import type { Family } from '@/lib/badges'
import { paint } from '@/lib/board3d/units'
import type { MedalLook, Metal } from '@/lib/medals'
import { type EmbossedIcon, embossIcon } from './icon'
import { ICON, outline } from './outline'

/** Largeur du listel, et demi-épaisseur de la médaille. */
const RIM = 0.14
const HALF = 0.105
const RIM_STEPS = 28
/** Le fond est en creux sous le listel. */
const FLOOR = 0.05
const TEXTURE = 1024

/** L'émail du fond, assez sombre pour que toutes les icônes s'y détachent. */
const ENAMEL: Record<Family, [light: string, dark: string]> = {
  precision: ['#c22b36', '#5a0f1b'],
  scores: ['#c25a14', '#571f08'],
  regularite: ['#12828a', '#063a45'],
  progression: ['#2b8f4c', '#0b3d24'],
  assiduite: ['#2f5fd0', '#122566'],
  duels: ['#7b2fa8', '#2e0f4d'],
  jeux: ['#157a44', '#06331f'],
  tournois: ['#22307a', '#0a1033'],
  secrets: ['#3a2a78', '#0d0924'],
}

const METAL: Record<Metal, THREE.MeshPhysicalMaterialParameters> = {
  bronze: { color: '#c9793f', roughness: 0.3 },
  argent: { color: '#dfe4ee', roughness: 0.2 },
  or: { color: '#ffc12e', roughness: 0.17 },
  nuit: { color: '#9a86ea', roughness: 0.2, iridescence: 0.8, iridescenceIOR: 1.7 },
  platine: { color: '#f2fbff', roughness: 0.08, iridescence: 0.65, iridescenceIOR: 1.6 },
}

export interface MedalFonts {
  display: string
  body: string
  emoji: string
}

/** Les polices de l'app, une fois prêtes à être peintes ; l'icône arrive en tranche à part. */
export async function medalFonts(icon: string): Promise<MedalFonts> {
  const style = getComputedStyle(document.body)
  const read = (name: string) => style.getPropertyValue(name).trim() || 'sans-serif'
  const fonts = {
    display: read('--font-display'),
    body: read('--font-body'),
    emoji: read('--font-emoji'),
  }
  await Promise.all([
    document.fonts.load(`800 80px ${fonts.display}`),
    document.fonts.load(`500 40px ${fonts.body}`),
    document.fonts.load(`80px ${fonts.emoji}`, icon),
  ]).catch(() => {})
  return fonts
}

export interface Medal {
  object: THREE.Group
  /** Du flan de fer à la médaille en couleurs, ou l'inverse. */
  strike: (struck: boolean) => void
  dispose: () => void
}

const shapeOf = (family: Family, inset: number) => new THREE.Shape(outline(family, inset))

/** Le disque plein d'une face, dont l'image couvre le carré de -1 à 1. */
function faceGeometry(family: Family) {
  const geometry = new THREE.ShapeGeometry(shapeOf(family, RIM - 0.04))
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 2 + 0.5, position.getY(i) / 2 + 0.5)
  }
  return geometry
}

/**
 * Le listel : un jonc bombé qui suit la silhouette. `only` n'en garde que
 * certains arcs, et `swell` les gonfle un peu pour les poser par-dessus.
 */
function rimGeometry(family: Family, only = (_angle: number) => true, swell = 0) {
  const loops = Array.from({ length: RIM_STEPS }, (_, i) => {
    const angle = (i / RIM_STEPS) * Math.PI * 2
    const [x, z] = [Math.cos(angle), Math.sin(angle)]
    // Un rectangle arrondi plutôt qu'un cercle : le dessus reste assez plat pour briller.
    const reach = (Math.abs(x) ** 3 + Math.abs(z) ** 3) ** (-1 / 3)
    const inset = RIM / 2 - (RIM / 2 + swell) * x * reach
    return outline(family, inset).map(({ x, y }) => [x, y, z * reach * (HALF + swell)])
  })
  const around = loops[0].length
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(loops.flat(2), 3))
  const index: number[] = []
  for (let i = 0; i < RIM_STEPS; i++) {
    for (let j = 0; j < around; j++) {
      if (!only((j / around) * Math.PI * 2)) continue
      const here = i * around + j
      const next = i * around + ((j + 1) % around)
      const up = ((i + 1) % RIM_STEPS) * around
      index.push(here, next, up + j, next, up + ((j + 1) % around), up + j)
    }
  }
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Le fond guilloché : des rayons fins gravés sous l'émail. */
function enamelTexture([light, dark]: [string, string]) {
  const half = TEXTURE / 4
  return paint(half * 2, half * 2, (ctx) => {
    const glow = ctx.createRadialGradient(half, half * 0.8, 0, half, half, half)
    glow.addColorStop(0, light)
    glow.addColorStop(1, dark)
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, half * 2, half * 2)
    ctx.translate(half, half)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)'
    ctx.lineWidth = 2
    for (let i = 0; i < 72; i++) {
      ctx.rotate((Math.PI * 2) / 72)
      ctx.beginPath()
      ctx.moveTo(half * 0.12, 0)
      ctx.quadraticCurveTo(half * 0.6, half * 0.12, half * 1.42, 0)
      ctx.stroke()
    }
  })
}

/** Coupe un texte en lignes qui tiennent dans `width`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
    if (lines.length > 0 && ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** Le dos : la famille, le nom et la condition, en noir sur blanc ; sert de couleur et de gravure. */
function backTexture({ label, description, shelf, family }: MedalLook, fonts: MedalFonts) {
  return paint(TEXTURE, TEXTURE, (ctx) => {
    const half = TEXTURE / 2
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, TEXTURE, TEXTURE)
    // Une couronne de cible, à peine creusée.
    ctx.strokeStyle = '#dedede'
    ctx.lineWidth = 34
    for (let i = 0; i < 20; i += 2) {
      const from = ((i - 0.5) / 20) * Math.PI * 2
      ctx.beginPath()
      ctx.arc(half, half, half * (family === 'secrets' ? 0.62 : 0.7), from, from + Math.PI / 10)
      ctx.stroke()
    }
    ctx.strokeStyle = '#6b6b6b'
    ctx.lineWidth = 5
    ctx.beginPath()
    for (const [i, { x, y }] of outline(family, RIM + 0.06).entries()) {
      if (i === 0) ctx.moveTo(half + x * half, half - y * half)
      else ctx.lineTo(half + x * half, half - y * half)
    }
    ctx.closePath()
    ctx.stroke()

    // Le losange est étroit loin de son centre.
    const width = TEXTURE * (family === 'secrets' ? 0.52 : 0.62)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#1d1d1d'
    let size = 128
    let title: string[]
    do {
      size -= 6
      ctx.font = `800 ${size}px ${fonts.display}`
      title = wrap(ctx, label.toUpperCase(), width)
    } while (
      size > 56 &&
      (title.length > 2 || title.some((line) => ctx.measureText(line).width > width))
    )
    const small = `500 40px ${fonts.body}`
    ctx.font = small
    const body = wrap(ctx, description, width)
    const height = title.length * size * 0.94 + 34 + body.length * 50
    let y = half - height / 2 + size * 0.78 + (family === 'duels' ? -40 : 0)

    ctx.font = `700 38px ${fonts.display}`
    ctx.fillStyle = '#4a4a4a'
    ctx.fillText(shelf.toUpperCase(), half, y - size * 0.78 - 26)
    ctx.fillStyle = '#1d1d1d'
    ctx.font = `800 ${size}px ${fonts.display}`
    for (const line of title) {
      ctx.fillText(line, half, y)
      y += size * 0.94
    }
    y += 34 - size * 0.94 + 46
    ctx.font = small
    for (const line of body) {
      ctx.fillText(line, half, y)
      y += 50
    }
    ctx.font = `800 36px ${fonts.display}`
    ctx.fillStyle = '#4a4a4a'
    ctx.fillText('MYLEGIDARTS', half, y + 22)
  })
}

/** Les pastilles claires d'un jeton de casino, sur la tranche des « Autres jeux ». */
const onChipMark = (angle: number) => (angle / (Math.PI / 4)) % 1 < 0.27

/** Une médaille de rayon 1 centrée sur l'origine, face vers +z et dos gravé vers -z. */
export function buildMedal(look: MedalLook, fonts: MedalFonts): Medal {
  const { family, metal } = look
  const object = new THREE.Group()
  const textures: THREE.Texture[] = []
  const colored = (canvas: HTMLCanvasElement) => {
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    textures.push(texture)
    return texture
  }
  const icon: EmbossedIcon = embossIcon(look.icon, fonts.emoji)
  textures.push(icon.color, icon.plain)
  const enamelMap = colored(enamelTexture(ENAMEL[family]))
  const backMap = colored(backTexture(look, fonts))

  const precious = new THREE.MeshPhysicalMaterial({
    metalness: 1,
    envMapIntensity: 1.9,
    ...METAL[metal],
  })
  const iron = new THREE.MeshPhysicalMaterial({
    color: '#4d5570',
    metalness: 0.85,
    roughness: 0.46,
    envMapIntensity: 1.7,
  })
  const engraved = precious.clone()
  engraved.setValues({ map: backMap, bumpMap: backMap, bumpScale: 5, roughness: 0.38 })
  const ironBack = iron.clone()
  ironBack.setValues({ map: backMap, bumpMap: backMap, bumpScale: 5 })
  const enamel = new THREE.MeshPhysicalMaterial({
    map: enamelMap,
    bumpMap: enamelMap,
    bumpScale: 1.5,
    metalness: 0.35,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  })
  const ironFloor = iron.clone()
  ironFloor.setValues({ color: '#2c3247', bumpMap: enamelMap, bumpScale: 1.5 })
  const painted = new THREE.MeshPhysicalMaterial({
    map: icon.color,
    alphaTest: 0.4,
    alphaToCoverage: true,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    emissive: '#ffffff',
    emissiveMap: icon.color,
    emissiveIntensity: 0.12,
  })
  const ironIcon = iron.clone()
  ironIcon.setValues({ color: '#69728f', map: icon.plain, alphaTest: 0.4, alphaToCoverage: true })
  const ivory = new THREE.MeshPhysicalMaterial({ color: '#f3ead2', roughness: 0.4, clearcoat: 1 })
  const materials = [
    precious,
    iron,
    engraved,
    ironBack,
    enamel,
    ironFloor,
    painted,
    ironIcon,
    ivory,
  ]

  const rim = new THREE.Mesh(rimGeometry(family), precious)
  const face = faceGeometry(family)
  const front = new THREE.Mesh(face, enamel)
  front.position.z = FLOOR
  const back = new THREE.Mesh(face, engraved)
  back.position.z = -FLOOR
  back.rotation.y = Math.PI
  const relief = new THREE.Mesh(icon.geometry, painted)
  const { size, y } = ICON[family]
  relief.scale.set(size, size, 1)
  relief.position.set(0, y, FLOOR)
  const marks =
    family === 'jeux' ? [new THREE.Mesh(rimGeometry(family, onChipMark, 0.007), ivory)] : []
  object.add(rim, front, back, relief, ...marks)

  const strike = (struck: boolean) => {
    rim.material = struck ? precious : iron
    front.material = struck ? enamel : ironFloor
    back.material = struck ? engraved : ironBack
    relief.material = struck ? painted : ironIcon
    for (const mark of marks) mark.material = struck ? ivory : iron
  }
  strike(look.struck)

  return {
    object,
    strike,
    dispose: () => {
      for (const mesh of [rim, front, relief, ...marks]) mesh.geometry.dispose()
      for (const item of [...materials, ...textures]) item.dispose()
    },
  }
}
