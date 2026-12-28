import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BARRELS, type DartSkin, RARES, SHAPES, type Shape, skinColor } from '@/lib/dartSkins'
import { flightTexture } from './flightArt'

/** Enfoncement de la pointe dans le sisal. */
const DEPTH = 0.08

export interface DartModel {
  /** Pivot à la pointe : l'orienter penche la fléchette autour de son impact. */
  pivot: THREE.Group
  /** Pastille d'impact, pour les vues où la fléchette elle-même est masquée. */
  mark: THREE.Mesh
  dispose: () => void
}

export interface DartKit {
  /** `spectral` : une fléchette de fantôme, translucide et sans ombre. */
  build: (skin: DartSkin, layer: number, markLayer: number, spectral?: boolean) => DartModel
  dispose: () => void
}

/** Un profil tourné autour de l'axe de la fléchette (z, pointe à l'origine). */
function turned(profile: [radius: number, along: number][], segments: number) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([radius, along]) => new THREE.Vector2(radius, along)),
    segments,
  )
  geometry.rotateX(Math.PI / 2)
  return geometry
}

/** Le grip du fût : une gorge tous les 2,5 mm. */
function barrelProfile(): [number, number][] {
  const profile: [number, number][] = [
    [0.012, 0.3],
    [0.03, 0.34],
  ]
  for (let along = 0.38; along < 0.78; along += 0.025) {
    profile.push([0.034, along], [0.034, along + 0.014], [0.029, along + 0.017])
  }
  profile.push([0.032, 0.8], [0.02, 0.84])
  return profile
}

/** Le contour d'une ailette : distance à l'axe, puis position le long de la fléchette. */
const OUTLINES: Record<Shape, (shape: THREE.Shape) => void> = {
  standard: (shape) => {
    shape.moveTo(0, 1.12)
    shape.lineTo(0.14, 1.22)
    shape.quadraticCurveTo(0.2, 1.26, 0.2, 1.33)
    shape.lineTo(0.19, 1.5)
    shape.lineTo(0, 1.54)
  },
  fine: (shape) => {
    shape.moveTo(0, 1.08)
    shape.lineTo(0.075, 1.18)
    shape.quadraticCurveTo(0.11, 1.23, 0.11, 1.3)
    shape.lineTo(0.1, 1.55)
    shape.lineTo(0, 1.58)
  },
  poire: (shape) => {
    shape.moveTo(0, 1.12)
    shape.bezierCurveTo(0.05, 1.2, 0.2, 1.26, 0.2, 1.4)
    shape.bezierCurveTo(0.2, 1.52, 0.1, 1.56, 0, 1.57)
  },
  losange: (shape) => {
    shape.moveTo(0, 1.1)
    shape.lineTo(0.21, 1.37)
    shape.lineTo(0, 1.58)
  },
}

function flightGeometry(outline: Shape) {
  const shape = new THREE.Shape()
  OUTLINES[outline](shape)
  shape.closePath()
  const quarter = new THREE.ShapeGeometry(shape, 8)
  // Le motif couvre l'ailette : de l'axe au bord, et de l'avant à l'arrière.
  const { position, uv } = quarter.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 0.21, (position.getY(i) - 1.08) / 0.5)
  }
  quarter.rotateX(Math.PI / 2)
  const quarters = [0, 1, 2, 3].map((i) => quarter.clone().rotateZ((i * Math.PI) / 2))
  const merged = mergeGeometries(quarters)
  for (const part of [quarter, ...quarters]) part.dispose()
  return merged
}

/** Une matière de lumière pâle : les fléchettes d'un fantôme, et le modèle Spectre. */
const mist = (color: string, opacity: number) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.55,
    roughness: 0.5,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

function flightMaterial({ color, rare }: DartSkin) {
  if (rare === 'spectre') return mist('#a9dcff', 0.6)
  if (rare === 'or') {
    return new THREE.MeshStandardMaterial({
      color: '#ffc531',
      metalness: 0.75,
      roughness: 0.24,
      envMapIntensity: 2.6,
      emissive: '#ff9d00',
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide,
    })
  }
  const map = rare && flightTexture(rare)
  return new THREE.MeshStandardMaterial({
    color: map ? '#ffffff' : color,
    map,
    roughness: 0.4,
    side: THREE.DoubleSide,
    emissive: map ? '#ffffff' : color,
    emissiveMap: map,
    emissiveIntensity: map ? 0.2 : 0.12,
  })
}

/** Géométries et métaux partagés par toutes les fléchettes. */
export function createDartKit(): DartKit {
  const steel = new THREE.MeshStandardMaterial({
    color: '#d5d9e0',
    metalness: 1,
    roughness: 0.25,
    envMapIntensity: 2.4,
  })
  const shaftMaterial = new THREE.MeshStandardMaterial({ color: '#15171f', roughness: 0.45 })
  const point = turned(
    [
      [0, 0],
      [0.011, 0.06],
      [0.011, 0.31],
    ],
    10,
  )
  const barrel = turned(barrelProfile(), 20)
  const shaft = turned(
    [
      [0.018, 0.83],
      [0.022, 0.88],
      [0.014, 0.98],
      [0.02, 1.2],
      [0.02, 1.4],
    ],
    12,
  )
  const flights = Object.fromEntries(SHAPES.map(({ id }) => [id, flightGeometry(id)])) as Record<
    Shape,
    THREE.BufferGeometry
  >
  const dot = new THREE.RingGeometry(0.014, 0.03, 24)

  /** Une matière par modèle, partagée par toutes ses fléchettes. */
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const once = (key: string, make: () => THREE.MeshStandardMaterial) => {
    const known = materials.get(key)
    if (known) return known
    const made = make()
    materials.set(key, made)
    return made
  }
  const flightOf = (skin: DartSkin) =>
    once(`ailettes:${skin.rare ?? skin.color}`, () => flightMaterial(skin))
  const barrelOf = (skin: DartSkin) => {
    const id = RARES.find((rare) => rare.id === skin.rare)?.barrel ?? skin.barrel
    return once(
      `fût:${id}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: BARRELS.find((barrel) => barrel.id === id)?.color,
          metalness: 1,
          roughness: 0.34,
          envMapIntensity: 2.6,
        }),
    )
  }

  return {
    build: (skin, layer, markLayer, spectral = false) => {
      const pivot = new THREE.Group()
      const body = new THREE.Group()
      body.position.z = -DEPTH
      // Ailettes en croix de Saint-André : le segment reste visible au-dessus de la pointe.
      body.rotation.z = Math.PI / 4
      const veil = spectral
        ? once(`voile:${skinColor(skin)}`, () => mist(skinColor(skin), 0.5))
        : null
      for (const [geometry, material] of [
        [point, steel],
        [barrel, barrelOf(skin)],
        [shaft, shaftMaterial],
        [flights[skin.shape], flightOf(skin)],
      ] as const) {
        const mesh = new THREE.Mesh(geometry, veil ?? material)
        mesh.castShadow = !spectral
        mesh.layers.set(layer)
        body.add(mesh)
      }
      pivot.add(body)
      const markMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' })
      const mark = new THREE.Mesh(dot, markMaterial)
      mark.layers.set(markLayer)
      mark.visible = !spectral
      return { pivot, mark, dispose: () => markMaterial.dispose() }
    },
    dispose: () => {
      for (const item of [point, barrel, shaft, dot, steel, shaftMaterial]) item.dispose()
      for (const flight of Object.values(flights)) flight.dispose()
      for (const material of materials.values()) {
        material.map?.dispose()
        material.dispose()
      }
    },
  }
}
