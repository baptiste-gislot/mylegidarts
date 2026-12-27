import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SECTOR_STEP } from '@/lib/boardGeometry'
import { BOARD_SECTORS } from '@/lib/heatmap'
import { BOARD_MM } from '@/lib/realBoard'
import type { Dart } from '@/lib/scoring'
import { MM, paint } from './units'

const COLORS = {
  dark: '#14161d',
  light: '#ecdfbd',
  red: '#d92b33',
  green: '#148a4b',
  ring: '#0c0d12',
}

/** Côté du carreau de fibres, en unités de scène. */
const FIBRE_TILE = 0.7

/** Portion d'anneau dans le plan de la cible, angles depuis le haut, sens horaire. */
function sector(r0: number, r1: number, a0: number, a1: number, steps: number, color: string) {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const index: number[] = []
  const tint = new THREE.Color(color)
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps
    for (const r of [r0 * MM, r1 * MM]) {
      const x = r * Math.sin(a)
      const y = r * Math.cos(a)
      positions.push(x, y, 0)
      normals.push(0, 0, 1)
      uvs.push(x / FIBRE_TILE, y / FIBRE_TILE)
      colors.push(tint.r, tint.g, tint.b)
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
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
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
    sector(0, BOARD_MM.bullseye, 0, Math.PI * 2, 32, COLORS.red),
    sector(BOARD_MM.bullseye, BOARD_MM.bull, 0, Math.PI * 2, 48, COLORS.green),
    sector(BOARD_MM.doubleOut, BOARD_MM.edge, 0, Math.PI * 2, 120, COLORS.ring),
  ]
  BOARD_SECTORS.forEach((_, i) => {
    const a0 = (i - 0.5) * SECTOR_STEP
    const a1 = (i + 0.5) * SECTOR_STEP
    const even = i % 2 === 0
    for (const { r0, r1, scoring } of RINGS) {
      const color = scoring ? (even ? COLORS.red : COLORS.green) : even ? COLORS.dark : COLORS.light
      parts.push(sector(r0, r1, a0, a1, 8, color))
    }
  })
  const merged = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return merged
}

/** Le bout des fibres de sisal, vu de face : un semis de points serrés. */
function fibreTexture() {
  const size = 512
  const canvas = paint(size, size, (ctx) => {
    ctx.fillStyle = '#d6d6d6'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 26000; i++) {
      const shade = 150 + Math.random() * 105
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.55)`
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2.2, 1.4)
    }
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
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
  /** La surface éclairée, celle qui reçoit l'ombre des fléchettes. */
  surface: THREE.Mesh
  /** Éclaire le segment visé ; null éteint tout. */
  highlight: (dart: Dart | null) => void
}

export function buildFace(fontFamily: string): Face {
  const group = new THREE.Group()
  const fibres = fibreTexture()

  const surface = new THREE.Mesh(
    faceGeometry(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: fibres,
      bumpMap: fibres,
      bumpScale: 0.6,
      roughness: 0.92,
      metalness: 0,
    }),
  )
  surface.receiveShadow = true
  group.add(surface)

  const numbers = new THREE.Mesh(
    new THREE.RingGeometry(BOARD_MM.doubleOut * MM, BOARD_MM.edge * MM, 96),
    new THREE.MeshStandardMaterial({
      map: numberTexture(fontFamily),
      transparent: true,
      roughness: 0.5,
    }),
  )
  numbers.position.z = 0.006
  group.add(numbers)

  const wires = new THREE.Mesh(
    wireGeometry(),
    new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.95, roughness: 0.32 }),
  )
  group.add(wires)

  // La tranche de la cible, visible dès que la caméra quitte l'axe.
  const side = new THREE.Mesh(
    new THREE.CylinderGeometry(BOARD_MM.edge * MM, BOARD_MM.edge * MM, 0.38, 96, 1, true),
    new THREE.MeshStandardMaterial({ color: '#17181d', roughness: 0.85 }),
  )
  side.rotation.x = Math.PI / 2
  side.position.z = -0.19
  group.add(side)

  // Un seul maillage par anneau, tourné vers le secteur visé.
  const glow = new THREE.MeshBasicMaterial({
    color: '#ffd23f',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const half = SECTOR_STEP / 2
  const beams = [
    ...RINGS.map(({ r0, r1 }) => sector(r0, r1, -half, half, 8, '#ffffff')),
    sector(BOARD_MM.bullseye, BOARD_MM.bull, 0, Math.PI * 2, 48, '#ffffff'),
    sector(0, BOARD_MM.bullseye, 0, Math.PI * 2, 32, '#ffffff'),
  ].map((geometry) => {
    const mesh = new THREE.Mesh(geometry, glow)
    mesh.position.z = 0.003
    mesh.visible = false
    group.add(mesh)
    return mesh
  })

  return {
    group,
    surface,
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
