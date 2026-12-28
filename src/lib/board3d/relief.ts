import * as THREE from 'three'
import { SECTOR_STEP } from '@/lib/boardGeometry'
import { BOARD_SECTORS, HEAT_LEVELS, type HeatmapCounts, heatKey, heatLevel } from '@/lib/heatmap'
import { BOARD_MM, dartAt, type Impact } from '@/lib/realBoard'
import type { Dart, Mult } from '@/lib/scoring'
import { buildFace } from './face'
import { dismantle, roomEnvironment } from './room'
import { MM } from './units'

/** « relief » : chaque segment monte selon ses impacts. « impacts » : un point par fléchette. */
export type ReliefView = 'relief' | 'impacts'

export interface Relief {
  setHeat: (heat: HeatmapCounts) => void
  setImpacts: (impacts: Impact[]) => void
  setView: (view: ReliefView) => void
  dispose: () => void
}

export interface ReliefOptions {
  container: HTMLElement
  /** Le segment sous le curseur, et où le nommer. Null hors de la cible. */
  onAim: (dart: Dart | null, x: number, y: number) => void
  onLost: () => void
}

const FOV = 26
/** Rayon à faire tenir dans la largeur ; en hauteur, une cible penchée en prend moins. */
const REACH = 2.4
const LOW = 0.76
/** Hauteur du segment le plus touché. */
const PEAK = 0.95
/** Fente entre deux segments. */
const GAP = 0.011
/** Inclinaison de la caméra par rapport à la face : table basse, ou vue de face. */
const TILT = { relief: 0.86, impacts: 0.3 }
const MAX_POINTS = 4000

const RINGS: { r0: number; r1: number; mult: Mult }[] = [
  { r0: BOARD_MM.bull, r1: BOARD_MM.tripleIn, mult: 1 },
  { r0: BOARD_MM.tripleIn, r1: BOARD_MM.tripleOut, mult: 3 },
  { r0: BOARD_MM.tripleOut, r1: BOARD_MM.doubleIn, mult: 1 },
  { r0: BOARD_MM.doubleIn, r1: BOARD_MM.doubleOut, mult: 2 },
]

const EXTRUDE = { depth: 1, bevelEnabled: false, curveSegments: 10 }

/** Un segment d'épaisseur 1, dans l'axe du 20 ; sa hauteur se règle par l'échelle. */
function wedge(r0: number, r1: number) {
  const inner = r0 * MM + GAP / 2
  const outer = r1 * MM - GAP / 2
  const half = SECTOR_STEP / 2
  const top = Math.PI / 2
  // La fente garde la même largeur du centre au bord.
  const near = half - GAP / 2 / inner
  const far = half - GAP / 2 / outer
  const shape = new THREE.Shape()
  shape.absarc(0, 0, outer, top - far, top + far, false)
  shape.absarc(0, 0, inner, top + near, top - near, true)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, EXTRUDE)
}

function ring(r0: number, r1: number) {
  const shape = new THREE.Shape()
  shape.absarc(0, 0, r1 * MM - GAP / 2, 0, Math.PI * 2, false)
  if (r0 > 0) {
    const hole = new THREE.Path()
    hole.absarc(0, 0, r0 * MM + GAP / 2, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  return new THREE.ExtrudeGeometry(shape, { ...EXTRUDE, curveSegments: 32 })
}

interface Column {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  dart: Dart
  height: number
  target: number
}

/** La carte des impacts d'un joueur sur une cible en volume, que le curseur fait pivoter. */
export function createRelief({ container, onAim, onLost }: ReliefOptions): Relief {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  const canvas = renderer.domElement
  container.append(canvas)

  const scene = new THREE.Scene()
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.5
  const key = new THREE.DirectionalLight('#fff3da', 2.4)
  key.position.set(-4, 2.5, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 })
  scene.add(key)

  const style = getComputedStyle(document.body)
  const face = buildFace(style.getPropertyValue('--font-display').trim() || 'sans-serif')
  scene.add(face.group)

  /** Les mêmes paliers que la légende. */
  const ramp = Array.from(
    { length: HEAT_LEVELS },
    (_, i) => new THREE.Color(style.getPropertyValue(`--heat-${i + 1}`).trim() || '#ffd23f'),
  )

  const wedges = RINGS.map(({ r0, r1 }) => wedge(r0, r1))
  const bull = ring(BOARD_MM.bullseye, BOARD_MM.bull)
  const bullseye = ring(0, BOARD_MM.bullseye)
  const columns: Column[] = []
  function raise(geometry: THREE.BufferGeometry, dart: Dart, turn: number) {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 }),
    )
    mesh.rotation.z = turn
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.visible = false
    scene.add(mesh)
    columns.push({ mesh, dart, height: 0, target: 0 })
  }
  BOARD_SECTORS.forEach((sector, i) => {
    RINGS.forEach(({ mult }, j) => {
      raise(wedges[j], { sector, mult }, -i * SECTOR_STEP)
    })
  })
  raise(bull, { sector: 25, mult: 1 }, 0)
  raise(bullseye, { sector: 25, mult: 2 }, 0)

  const points = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 12, 8),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    MAX_POINTS,
  )
  points.count = 0
  points.frustumCulled = false
  scene.add(points)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)
  let view: ReliefView = 'relief'
  /** Recul de la caméra : vue de face, et vue penchée. */
  const distance = { impacts: 10, relief: 10 }
  let tilt = TILT.relief
  let yaw = 0
  let cursor: { x: number; y: number } | null = null
  let last = 0
  let aimed = ''

  function resize() {
    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    camera.aspect = width / height
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    distance.impacts = REACH / half / Math.min(1, camera.aspect) + 0.3
    distance.relief = REACH / half / Math.min(1 / LOW, camera.aspect) + 0.9
    camera.updateProjectionMatrix()
  }

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  function dartUnder(at: { x: number; y: number }): Dart | null {
    pointer.set((at.x / container.clientWidth) * 2 - 1, 1 - (at.y / container.clientHeight) * 2)
    raycaster.setFromCamera(pointer, camera)
    const raised = columns.filter(({ mesh }) => mesh.visible)
    const [hit] = raycaster.intersectObjects(raised.map(({ mesh }) => mesh))
    if (hit) return raised.find(({ mesh }) => mesh === hit.object)?.dart ?? null
    const { origin, direction } = raycaster.ray
    const t = -origin.z / direction.z
    return dartAt((origin.x + direction.x * t) / MM, (origin.y + direction.y * t) / MM)
  }

  function aim() {
    const dart = cursor && dartUnder(cursor)
    const hit = dart?.sector ? dart : null
    for (const { mesh, dart: own } of columns) {
      const on = hit !== null && own.sector === hit.sector && own.mult === hit.mult
      mesh.material.emissive.set(on ? '#ffd23f' : '#000000')
      mesh.material.emissiveIntensity = on ? 0.45 : 0
    }
    face.highlight(hit)
    const now = hit && cursor ? `${heatKey(hit.sector, hit.mult)}:${cursor.x}:${cursor.y}` : ''
    if (now === aimed) return
    aimed = now
    onAim(hit, cursor?.x ?? 0, cursor?.y ?? 0)
  }

  function frame(time: number) {
    const delta = Math.min(0.05, (time - last) / 1000)
    last = time
    const ease = calm ? 1 : 1 - Math.exp(-delta * 5)
    for (const column of columns) {
      column.height += ((view === 'relief' ? column.target : 0) - column.height) * ease
      column.mesh.visible = column.height > 0.004
      column.mesh.scale.z = Math.max(0.001, column.height)
    }
    tilt += (TILT[view] - tilt) * ease
    // Le curseur fait tourner la cible ; sans lui, elle se balance lentement.
    const wanted = cursor
      ? (cursor.x / container.clientWidth - 0.5) * 0.9
      : calm
        ? 0
        : Math.sin(time / 3200) * 0.28
    yaw += (wanted - yaw) * (calm ? 1 : 1 - Math.exp(-delta * 2.5))
    // Penchée, la cible tourne comme sur un plateau ; de face, le 20 reste en haut
    // et c'est la caméra qui se décale.
    const lying = THREE.MathUtils.inverseLerp(TILT.impacts, TILT.relief, tilt)
    const spin = yaw * lying
    const away = THREE.MathUtils.lerp(distance.impacts, distance.relief, lying)
    camera.position.set(
      Math.sin(spin) * Math.sin(tilt) * away + yaw * (1 - lying) * away * 0.45,
      -Math.cos(spin) * Math.sin(tilt) * away,
      Math.cos(tilt) * away,
    )
    camera.up.set(-Math.sin(spin), Math.cos(spin), 0)
    // Penchée, son bord avant prend plus de place : on vise un peu devant le centre.
    const front = 0.36 * lying
    camera.lookAt(Math.sin(spin) * front, -Math.cos(spin) * front, 0.12 * lying)
    camera.updateMatrixWorld()
    aim()
    renderer.render(scene, camera)
  }

  const local = (event: PointerEvent) => {
    const box = container.getBoundingClientRect()
    cursor = { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const leave = () => {
    cursor = null
  }
  container.addEventListener('pointermove', local)
  container.addEventListener('pointerdown', local)
  container.addEventListener('pointerleave', leave)

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()
  // Hors de l'écran, rien ne se dessine ; à son arrivée, le relief monte.
  const watcher = new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting ? frame : null)
  })
  watcher.observe(container)
  let disposed = false
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (!disposed) onLost()
  })

  const place = new THREE.Matrix4()
  const tint = new THREE.Color()
  return {
    setHeat: ({ hits, max }) => {
      for (const column of columns) {
        const count = hits.get(heatKey(column.dart.sector, column.dart.mult)) ?? 0
        column.target = count === 0 ? 0 : 0.05 + (PEAK * count) / max
        if (count > 0) column.mesh.material.color.copy(ramp[heatLevel(count, max) - 1])
      }
    },
    setImpacts: (impacts) => {
      const shown = impacts.slice(-MAX_POINTS)
      points.count = shown.length
      shown.forEach((impact, i) => {
        points.setMatrixAt(i, place.makeTranslation(impact.x * MM, impact.y * MM, 0.03))
        const strong = impact.mult === 3 || impact.sector === 25
        points.setColorAt(
          i,
          tint.set(impact.sector === 0 ? '#ff6b6e' : strong ? '#ffd23f' : '#6fd0ff'),
        )
      })
      points.instanceMatrix.needsUpdate = true
      if (points.instanceColor) points.instanceColor.needsUpdate = true
    },
    setView: (next) => {
      view = next
      points.visible = next === 'impacts'
    },
    dispose: () => {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      watcher.disconnect()
      container.removeEventListener('pointermove', local)
      container.removeEventListener('pointerdown', local)
      container.removeEventListener('pointerleave', leave)
      points.dispose()
      environment.dispose()
      key.dispose()
      dismantle(scene, renderer)
      canvas.remove()
    },
  }
}
