import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SECTOR_STEP } from '@/lib/boardGeometry'
import { BOARD_SECTORS } from '@/lib/heatmap'
import { BOARD_MM } from '@/lib/realBoard'
import type { Dart } from '@/lib/scoring'
import { type FaceLook, STUDIO_FACE } from './boardLooks'
import { friezeTexture, grainTexture } from './boardSurfaces'
import { MM, paint } from './units'

/** La teinte d'une zone de la cible, qu'une autre cible remplace. */
type Tone = 'dark' | 'light' | 'hot' | 'cold' | 'crown'
const TONES: Tone[] = ['dark', 'light', 'hot', 'cold', 'crown']

/** Côté du carreau de fibres, en unités de scène. */
const FIBRE_TILE = 0.7

/** Portion d'anneau dans le plan de la cible, angles depuis le haut, sens horaire. */
function sector(r0: number, r1: number, a0: number, a1: number, steps: number, tone?: Tone) {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const tones: number[] = []
  const index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps
    for (const r of [r0 * MM, r1 * MM]) {
      const x = r * Math.sin(a)
      const y = r * Math.cos(a)
      positions.push(x, y, 0)
      normals.push(0, 0, 1)
      uvs.push(x / FIBRE_TILE, y / FIBRE_TILE)
      if (tone) tones.push(TONES.indexOf(tone))
    }
    if (i < steps) {
      const inner = i * 2
      index.push(inner, inner + 2, inner + 3, inner, inner + 3, inner + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  if (tone) geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 1))
  geometry.setIndex(index)
  return geometry
}

const RINGS = [
  { r0: BOARD_MM.bull, r1: BOARD_MM.tripleIn, scoring: false },
  { r0: BOARD_MM.tripleIn, r1: BOARD_MM.tripleOut, scoring: true },
  { r0: BOARD_MM.tripleOut, r1: BOARD_MM.doubleIn, scoring: false },
  { r0: BOARD_MM.doubleIn, r1: BOARD_MM.doubleOut, scoring: true },
]

function faceGeometry() {
  const parts = [
    sector(0, BOARD_MM.bullseye, 0, Math.PI * 2, 32, 'hot'),
    sector(BOARD_MM.bullseye, BOARD_MM.bull, 0, Math.PI * 2, 48, 'cold'),
    sector(BOARD_MM.doubleOut, BOARD_MM.edge, 0, Math.PI * 2, 120, 'crown'),
  ]
  BOARD_SECTORS.forEach((_, i) => {
    const a0 = (i - 0.5) * SECTOR_STEP
    const a1 = (i + 0.5) * SECTOR_STEP
    const even = i % 2 === 0
    for (const { r0, r1, scoring } of RINGS) {
      const tone = scoring ? (even ? 'hot' : 'cold') : even ? 'dark' : 'light'
      parts.push(sector(r0, r1, a0, a1, 8, tone))
    }
  })
  const merged = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return merged
}

/** La couronne des numéros, dans la fonte d'affichage de l'app. */
function numberTexture(fontFamily: string) {
  const size = 2048
  const scale = size / (BOARD_MM.edge * 2)
  const canvas = paint(size, size, (ctx) => {
    ctx.translate(size / 2, size / 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `700 ${35 * scale}px ${fontFamily}`
    ctx.fillStyle = '#f1efe6'
    BOARD_SECTORS.forEach((value, i) => {
      const a = i * SECTOR_STEP
      const r = 196 * scale
      ctx.save()
      ctx.translate(r * Math.sin(a), -r * Math.cos(a))
      // Comme sur une vraie cible, les numéros du bas restent lisibles à l'endroit.
      ctx.rotate(Math.cos(a) < -0.01 ? a + Math.PI : a)
      ctx.fillText(String(value), 0, 0)
      ctx.restore()
    })
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** L'araignée : vingt lames et six cercles d'acier, en un seul maillage. */
function wireGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const length = (BOARD_MM.doubleOut - BOARD_MM.bull) * MM
  const middle = ((BOARD_MM.doubleOut + BOARD_MM.bull) / 2) * MM
  for (let i = 0; i < BOARD_SECTORS.length; i++) {
    const blade = new THREE.BoxGeometry(0.009, length, 0.016)
    blade.translate(0, middle, 0.008)
    blade.rotateZ(-(i + 0.5) * SECTOR_STEP)
    parts.push(blade)
  }
  for (const radius of [
    BOARD_MM.bullseye,
    BOARD_MM.bull,
    BOARD_MM.tripleIn,
    BOARD_MM.tripleOut,
    BOARD_MM.doubleIn,
    BOARD_MM.doubleOut,
  ]) {
    const ring = new THREE.TorusGeometry(radius * MM, 0.006, 6, 120)
    ring.translate(0, 0, 0.008)
    parts.push(ring)
  }
  const merged = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return merged
}

export interface Face {
  group: THREE.Group
  /** Éclaire le segment visé ; null éteint tout. */
  highlight: (dart: Dart | null) => void
  /** Fabrique d'avance ce qu'il faut pour cette cible, et rend ses textures à charger. */
  prepare: (look: FaceLook) => THREE.Texture[]
  /** Change de matières ; les zones et les numéros ne bougent pas. */
  dress: (look: FaceLook) => void
}

export function buildFace(fontFamily: string): Face {
  const group = new THREE.Group()
  /** Les matières déjà fabriquées : le grain, puis la frise s'il y en a une. */
  const wardrobe = new Map<FaceLook, THREE.Texture[]>()
  const prepare = (look: FaceLook) => {
    let textures = wardrobe.get(look)
    if (!textures) {
      const { grain, frieze: band } = look
      textures = [grainTexture(grain), ...(band ? [friezeTexture(band)] : [])]
      wardrobe.set(look, textures)
    }
    return textures
  }
  const [sisal] = prepare(STUDIO_FACE)

  const geometry = faceGeometry()
  const tones = geometry.getAttribute('tone')
  geometry.deleteAttribute('tone')
  const colors = new THREE.BufferAttribute(new Float32Array(tones.count * 3), 3)
  geometry.setAttribute('color', colors)
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: sisal,
    bumpMap: sisal,
    bumpScale: 0.6,
  })
  const surface = new THREE.Mesh(geometry, material)
  surface.receiveShadow = true
  group.add(surface)

  const crown = new THREE.RingGeometry(BOARD_MM.doubleOut * MM, BOARD_MM.edge * MM, 96)
  const numbers = new THREE.Mesh(
    crown,
    new THREE.MeshStandardMaterial({
      map: numberTexture(fontFamily),
      transparent: true,
      roughness: 0.5,
    }),
  )
  numbers.position.z = 0.006
  group.add(numbers)

  const frieze = new THREE.Mesh(
    crown,
    // Une image dès le départ : changer de frise ne recompile rien.
    new THREE.MeshStandardMaterial({
      map: sisal,
      transparent: true,
      roughness: 0.35,
      metalness: 0.45,
    }),
  )
  frieze.position.z = 0.0045
  frieze.visible = false
  group.add(frieze)

  const wires = new THREE.Mesh(
    wireGeometry(),
    new THREE.MeshStandardMaterial({ metalness: 0.95, roughness: 0.32 }),
  )
  group.add(wires)

  // La tranche de la cible, visible dès que la caméra quitte l'axe.
  const side = new THREE.Mesh(
    new THREE.CylinderGeometry(BOARD_MM.edge * MM, BOARD_MM.edge * MM, 0.38, 96, 1, true),
    new THREE.MeshStandardMaterial({ roughness: 0.85 }),
  )
  side.rotation.x = Math.PI / 2
  side.position.z = -0.19
  group.add(side)

  // Un seul maillage par anneau, tourné vers le secteur visé.
  const glow = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const half = SECTOR_STEP / 2
  const beams = [
    ...RINGS.map(({ r0, r1 }) => sector(r0, r1, -half, half, 8)),
    sector(BOARD_MM.bullseye, BOARD_MM.bull, 0, Math.PI * 2, 48),
    sector(0, BOARD_MM.bullseye, 0, Math.PI * 2, 32),
  ].map((geometry) => {
    const mesh = new THREE.Mesh(geometry, glow)
    mesh.position.z = 0.003
    mesh.visible = false
    group.add(mesh)
    return mesh
  })

  const dress = (look: FaceLook) => {
    const shades = TONES.map((tone) => new THREE.Color(look[tone]))
    for (let i = 0; i < tones.count; i++) {
      const shade = shades[tones.getX(i)]
      colors.setXYZ(i, shade.r, shade.g, shade.b)
    }
    colors.needsUpdate = true
    const [grain, band] = prepare(look)
    material.map = grain
    material.bumpMap = grain
    material.roughness = look.rough
    material.metalness = look.metal
    numbers.material.color.set(look.numbers)
    if (band) frieze.material.map = band
    frieze.visible = band !== undefined
    wires.material.color.set(look.wire)
    wires.material.emissive.set(look.wireGlow ?? '#000000')
    side.material.color.set(look.side)
    glow.color.set(look.aim)
  }
  dress(STUDIO_FACE)

  return {
    group,
    prepare,
    dress,
    highlight: (dart) => {
      for (const beam of beams) beam.visible = false
      if (!dart || dart.sector === 0) return
      if (dart.sector === 25) {
        beams[dart.mult === 2 ? 5 : 4].visible = true
        return
      }
      const turn = -(BOARD_SECTORS as readonly number[]).indexOf(dart.sector) * SECTOR_STEP
      // Un simple occupe deux zones, de part et d'autre du triple.
      const lit = dart.mult === 3 ? [1] : dart.mult === 2 ? [3] : [0, 2]
      for (const i of lit) {
        beams[i].rotation.z = turn
        beams[i].visible = true
      }
    },
  }
}
