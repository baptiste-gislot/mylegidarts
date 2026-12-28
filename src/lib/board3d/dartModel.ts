import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BARRELS, type DartSkin, type Rare, SHAPES, type Shape, skinColor } from '@/lib/dartSkins'
import { flightMaps, gripTexture } from './flightArt'
import { type Grip, RARE_LOOKS } from './rareLooks'

/** Enfoncement de la pointe dans le sisal. */
const DEPTH = 0.08

export interface DartModel {
  /** Pivot à la pointe : l'orienter penche la fléchette autour de son impact. */
  pivot: THREE.Group
}

export interface DartKit {
  /** `spectral` : une fléchette de fantôme, translucide et sans ombre. */
  build: (skin: DartSkin, spectral?: boolean) => DartModel
  /** Oublie les ailettes peintes des autres modèles, quand on les passe en revue. */
  keepOnly: (rare: Rare | null) => void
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

/** Le fût galbé des modèles rares, dont la gravure est peinte. */
const PREMIUM_BARREL: [number, number][] = [
  [0.012, 0.3],
  [0.025, 0.322],
  [0.033, 0.36],
  [0.036, 0.42],
  [0.037, 0.52],
  [0.036, 0.62],
  [0.032, 0.7],
  [0.034, 0.77],
  [0.032, 0.81],
  [0.02, 0.84],
]

/** La gravure suit la longueur du fût, pas l'écart entre deux points du profil. */
function unrolled(geometry: THREE.BufferGeometry) {
  const { position, uv } = geometry.attributes
  for (let i = 0; i < uv.count; i++) uv.setY(i, (position.getZ(i) - 0.3) / 0.54)
  return geometry
}

/** Les bagues d'un modèle rare : deux sur le fût, une au pied des ailettes. */
const RINGS = [
  { at: 0.375, radius: 0.0345 },
  { at: 0.735, radius: 0.033 },
  { at: 1.065, radius: 0.018 },
]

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

function outlineOf(id: Shape) {
  const shape = new THREE.Shape()
  OUTLINES[id](shape)
  return shape
}

/** Les quatre ailettes en croix, à partir d'une seule. */
function crossed(quarter: THREE.BufferGeometry[]) {
  const parts = quarter.flatMap((part) =>
    [0, 1, 2, 3].map((i) => part.clone().rotateZ((i * Math.PI) / 2)),
  )
  const merged = mergeGeometries(parts)
  for (const part of [...quarter, ...parts]) part.dispose()
  return merged
}

function flightGeometry(id: Shape) {
  const shape = outlineOf(id)
  shape.closePath()
  const front = new THREE.ShapeGeometry(shape, 8)
  // Le motif couvre l'ailette : de l'axe au bord, et de l'avant à l'arrière.
  // Une ailette fine le resserre plutôt que de le couper.
  const reach = id === 'fine' ? 0.135 : 0.21
  const { position, uv } = front.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, Math.min(position.getX(i) / reach, 0.99) / 2, (position.getY(i) - 1.08) / 0.5)
  }
  // Chaque face a son dessin, à droite sur la texture pour le verso : les textes
  // ne se lisent jamais à l'envers.
  const back = front.clone()
  for (let i = 0; i < back.attributes.uv.count; i++) {
    back.attributes.uv.setX(i, back.attributes.uv.getX(i) + 0.5)
    back.attributes.normal.setXYZ(i, 0, 0, -1)
  }
  const index = back.getIndex()
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i + 1)
      index.setX(i + 1, index.getX(i + 2))
      index.setX(i + 2, second)
    }
  }
  return crossed([front.rotateX(Math.PI / 2), back.rotateX(Math.PI / 2)])
}

/** Les bagues et le liseré qui ourle les ailettes. */
function trimGeometry(id: Shape) {
  const contour = outlineOf(id)
    .getPoints(8)
    .map((point) => new THREE.Vector3(point.x, 0, point.y))
  const hem = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(contour, false, 'catmullrom', 0.05),
    40,
    0.0034,
    5,
  )
  const rings = RINGS.map(({ at, radius }) =>
    new THREE.TorusGeometry(radius, 0.006, 8, 24).translate(0, 0, at),
  )
  const hems = crossed([hem])
  const merged = mergeGeometries([hems, ...rings])
  for (const part of [hems, ...rings]) part.dispose()
  return merged
}

/** Une matière de lumière pâle : les fléchettes d'un fantôme. */
const mist = (color: string, opacity: number) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.55,
    roughness: 0.5,
    transparent: true,
    opacity,
    depthWrite: false,
  })

function rareFlight(rare: Rare): THREE.MeshStandardMaterial {
  const { varnish, iridescent, gleaming, misty } = RARE_LOOKS[rare]
  const { map, surface, relief } = flightMaps(rare)
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap: surface,
    metalnessMap: surface,
    roughness: 1,
    metalness: 1,
    bumpMap: relief,
    bumpScale: 1.6,
    // Le vernis ajoute un second reflet, net, par-dessus la peinture.
    clearcoat: varnish,
    clearcoatRoughness: 0.12,
    envMapIntensity: gleaming ? 3.2 : 1.5,
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: misty ? 0.55 : gleaming ? 0.3 : 0.16,
    ...(iridescent && {
      iridescence: 1,
      iridescenceIOR: 1.9,
      iridescenceThicknessRange: [260, 620],
    }),
    ...(misty && { transparent: true, depthWrite: false }),
  })
}

const plainFlight = (color: string) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.4,
    emissive: color,
    emissiveIntensity: 0.12,
  })

const metal = (color: string, roughness: number, bumpMap: THREE.Texture | null = null) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: 1,
    roughness,
    envMapIntensity: 2.6,
    bumpMap,
    bumpScale: 2.4,
  })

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
  const premiumBarrel = unrolled(turned(PREMIUM_BARREL, 28))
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
  const perShape = (make: (id: Shape) => THREE.BufferGeometry) =>
    Object.fromEntries(SHAPES.map(({ id }) => [id, make(id)])) as Record<
      Shape,
      THREE.BufferGeometry
    >
  const flights = perShape(flightGeometry)
  const trims = perShape(trimGeometry)

  /** Une matière par modèle, partagée par toutes ses fléchettes. */
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const once = (key: string, make: () => THREE.MeshStandardMaterial) => {
    const known = materials.get(key)
    if (known) return known
    const made = make()
    materials.set(key, made)
    return made
  }
  const grips = new Map<Grip, THREE.CanvasTexture>()
  const gripOf = (grip: Grip) => {
    const known = grips.get(grip)
    if (known) return known
    const made = gripTexture(grip)
    grips.set(grip, made)
    return made
  }

  type Part = readonly [THREE.BufferGeometry, THREE.Material]
  const stockParts = ({ shape, color, barrel: id }: DartSkin): Part[] => [
    [point, steel],
    [
      barrel,
      once(`fût:${id}`, () =>
        metal(BARRELS.find((known) => known.id === id)?.color ?? BARRELS[0].color, 0.34),
      ),
    ],
    [shaft, shaftMaterial],
    [flights[shape], once(`ailettes:${color}`, () => plainFlight(color))],
  ]
  const rareParts = (shape: Shape, rare: Rare): Part[] => {
    const look = RARE_LOOKS[rare]
    return [
      [point, steel],
      [premiumBarrel, once(`fût:${rare}`, () => metal(look.barrel, 0.28, gripOf(look.grip)))],
      [
        shaft,
        once(
          `corps:${rare}`,
          () => new THREE.MeshStandardMaterial({ color: look.shaft, roughness: 0.32 }),
        ),
      ],
      [trims[shape], once(`liseré:${rare}`, () => metal(look.trim, 0.22))],
      [flights[shape], once(`ailettes:${rare}`, () => rareFlight(rare))],
    ]
  }

  return {
    build: (skin, spectral = false) => {
      const pivot = new THREE.Group()
      const body = new THREE.Group()
      body.position.z = -DEPTH
      // Ailettes en croix de Saint-André : le segment reste visible au-dessus de la pointe.
      body.rotation.z = Math.PI / 4
      const veil = spectral
        ? once(`voile:${skinColor(skin)}`, () => mist(skinColor(skin), 0.5))
        : null
      const parts = skin.rare && !veil ? rareParts(skin.shape, skin.rare) : stockParts(skin)
      for (const [geometry, material] of parts) {
        const mesh = new THREE.Mesh(geometry, veil ?? material)
        mesh.castShadow = !spectral
        body.add(mesh)
      }
      pivot.add(body)
      return { pivot }
    },
    keepOnly: (rare) => {
      for (const [key, material] of materials) {
        if (!(material instanceof THREE.MeshPhysicalMaterial) || key === `ailettes:${rare}`)
          continue
        strip(material)
        materials.delete(key)
      }
    },
    dispose: () => {
      for (const item of [point, barrel, premiumBarrel, shaft, steel, shaftMaterial]) item.dispose()
      for (const shapes of [flights, trims]) {
        for (const geometry of Object.values(shapes)) geometry.dispose()
      }
      for (const material of materials.values()) strip(material)
      for (const grip of grips.values()) grip.dispose()
    },
  }
}

/** Libère une matière et ses textures. */
function strip(material: THREE.MeshStandardMaterial) {
  for (const texture of [material.map, material.roughnessMap, material.bumpMap]) texture?.dispose()
  material.dispose()
}
