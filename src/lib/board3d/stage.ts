import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { type FrameReport, frameReport } from '@/lib/frameStats'
import { dartAt, type Impact } from '@/lib/realBoard'
import { type Dart, dartValue } from '@/lib/scoring'
import { createDartKit, type DartModel } from './dartModel'
import { buildDecor } from './decor'
import { buildFace } from './face'
import { createLens, LENS_LAYER, LENS_SIZE } from './lens'
import { MM } from './units'

/** Les réglages d'image, du plus riche au plus léger. */
export const LEVELS = ['complet', 'allégé', 'minimal'] as const
export type Level = (typeof LEVELS)[number]

export interface BenchLine {
  level: Level
  /** Saisie : la loupe balaie la cible pendant que trois fléchettes se plantent. */
  aiming: FrameReport | null
  /** Ralenti : caméra en mouvement, au plus près puis en plan large. */
  replay: FrameReport | null
}

export interface StageEvents {
  /** Le segment sous le curseur, et où le nommer à l'écran. Null hors de la cible. */
  onAim: (dart: Dart | null, x: number, y: number) => void
  onPick: (impact: Impact) => void
  /** La pointe touche la cible. */
  onHit: (impact: Impact) => void
  onReplay: (running: boolean) => void
  /** Le pilote graphique a lâché la page. */
  onLost: () => void
}

export interface Stage {
  gpu: string
  resolution: () => string
  /** Images par seconde sur la dernière seconde. */
  fps: () => number
  setLevel: (level: Level) => void
  plant: (impact: Impact, color: string) => void
  undo: () => void
  clear: () => void
  /** Rejoue la dernière fléchette plantée, façon réalisation TV. */
  replay: () => void
  bench: (onLevel: (level: Level) => void) => Promise<BenchLine[] | null>
  dispose: () => void
}

interface PlantedDart {
  model: DartModel
  impact: Impact
  start: number
  duration: number
  landed: boolean
}

const FOV = 28
/** Calque des fléchettes, que la loupe ne filme pas. */
const DART_LAYER = 1
/** Hauteur à garder dans le cadre : la cible, son cadre lumineux et une marge. */
const FRAME_HEIGHT = 6.9
/** La cible est un peu au-dessus du centre : le bandeau de score occupe le bas. */
const FACE_Y = -0.34
/** Inclinaison d'une fléchette plantée, empennage vers le haut. */
const TILT = 0.34
const FLIGHT_S = 0.2
const WOBBLE_S = 0.7
/** Au-delà de la cible, le curseur redevient une flèche ordinaire. */
const LENS_REACH = 2.45

const REPLAY = { throwAt: 0.45, flight: 1.5, cut: 2.75, end: 4.5 }

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function createStage(container: HTMLElement, events: StageEvents): Stage {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.autoClear = false
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  // Les ombres ne se recalculent que lorsqu'une fléchette bouge.
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  container.append(canvas)

  const gl = renderer.getContext()
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = String(gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER))

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#060a1c')
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = 0.42

  const key = new THREE.SpotLight('#fff3da', 3.4, 0, 0.36, 0.5, 0)
  key.position.set(-2.8, 5, 9.5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 5
  key.shadow.camera.far = 16
  key.shadow.normalBias = 0.012
  key.shadow.radius = 2.5
  scene.add(key, key.target)

  const fontFamily =
    getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif'
  const face = buildFace(fontFamily)
  const decor = buildDecor()
  scene.add(face.group, decor.group)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)
  camera.layers.enable(DART_LAYER)
  const facePosition = new THREE.Vector3(0, FACE_Y, 13)
  const lookAt = new THREE.Vector3(0, FACE_Y, 0)
  const lens = createLens()

  const kit = createDartKit()
  // Une fléchette témoin garde les shaders compilés : pas d'à-coup au premier lancer.
  const witness = kit.build('#ffffff', DART_LAYER, LENS_LAYER)
  scene.add(witness.pivot)
  renderer.compile(scene, camera)
  witness.pivot.visible = false

  const view = { width: 1, height: 1 }
  let level: Level = 'complet'
  let darts: PlantedDart[] = []
  let cursor: { x: number; y: number } | null = null
  let replayStart: number | null = null
  let sampler: number[] | null = null
  let autopilotStart: number | null = null
  let benching = false
  let disposed = false
  let now = performance.now() / 1000
  const recent: number[] = []

  const pixelRatio = () => (level === 'complet' ? Math.min(window.devicePixelRatio, 2) : 1)

  function resize() {
    view.width = Math.max(1, container.clientWidth)
    view.height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(pixelRatio())
    renderer.setSize(view.width, view.height)
    lens.setPixelRatio(pixelRatio())
    camera.aspect = view.width / view.height
    camera.updateProjectionMatrix()
    const needed = Math.max(FRAME_HEIGHT, FRAME_HEIGHT / camera.aspect)
    facePosition.z = needed / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  }

  function setLevel(next: Level) {
    level = next
    decor.extras.visible = level === 'complet'
    key.castShadow = level !== 'minimal'
    const size = level === 'complet' ? 2048 : 1024
    if (key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size)
      key.shadow.map?.dispose()
      key.shadow.map = null
    }
    renderer.shadowMap.needsUpdate = true
    resize()
  }

  /* ---------- Viser ---------- */

  const ray = new THREE.Vector3()
  /** Le point du plan de la cible sous un pixel, en unités de scène. */
  function onBoard(x: number, y: number) {
    ray.set((x / view.width) * 2 - 1, 1 - (y / view.height) * 2, 0.5).unproject(camera)
    ray.sub(camera.position)
    const t = -camera.position.z / ray.z
    return { x: camera.position.x + ray.x * t, y: camera.position.y + ray.y * t }
  }

  function impactAt(x: number, y: number): Impact | null {
    const point = onBoard(x, y)
    const mm = {
      x: Math.round((point.x / MM) * 10) / 10,
      y: Math.round((point.y / MM) * 10) / 10,
    }
    const dart = dartAt(mm.x, mm.y)
    return dart && { dart, ...mm }
  }

  const local = (event: PointerEvent | MouseEvent) => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const onMove = (event: PointerEvent) => {
    cursor = event.pointerType === 'touch' ? null : local(event)
  }
  const onLeave = () => {
    cursor = null
  }
  const onClick = (event: MouseEvent) => {
    if (benching) return
    if (replayStart !== null) {
      endReplay()
      return
    }
    const { x, y } = local(event)
    const impact = impactAt(x, y)
    if (impact) events.onPick(impact)
  }
  const onContextLost = (event: Event) => {
    event.preventDefault()
    if (!disposed) events.onLost()
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('click', onClick)
  canvas.addEventListener('webglcontextlost', onContextLost)

  /* ---------- Fléchettes ---------- */

  function plant(impact: Impact, color: string) {
    const model = kit.build(color, DART_LAYER, LENS_LAYER)
    model.mark.position.set(impact.x * MM, impact.y * MM, 0.02)
    scene.add(model.pivot, model.mark)
    darts.push({ model, impact, start: now, duration: calm ? 0 : FLIGHT_S, landed: false })
  }

  function remove(dart: PlantedDart) {
    scene.remove(dart.model.pivot, dart.model.mark)
    dart.model.dispose()
    renderer.shadowMap.needsUpdate = true
  }

  function land(entry: PlantedDart) {
    entry.landed = true
    const { dart } = entry.impact
    if (dart.sector !== 0) {
      const color = dart.sector === 25 || dart.mult === 3 ? '#ffd23f' : '#5f7dff'
      decor.pulse(color, Math.min(1.2, 0.3 + dartValue(dart) / 60), now)
    }
    if (!benching) events.onHit(entry.impact)
  }

  function moveDart(entry: PlantedDart) {
    const { pivot } = entry.model
    const x = entry.impact.x * MM
    const y = entry.impact.y * MM
    const progress = entry.duration === 0 ? 1 : (now - entry.start) / entry.duration
    if (progress < 1) {
      const t = Math.max(0, progress)
      pivot.visible = progress >= 0
      pivot.position.set(
        x * t + x * 0.3 * (1 - t),
        y * t - 1.3 * (1 - t) + Math.sin(Math.PI * t) * 0.35,
        11 * (1 - t),
      )
      pivot.rotation.set(THREE.MathUtils.lerp(0.08, -TILT, t), 0, t * 1.4)
      renderer.shadowMap.needsUpdate = true
      return
    }
    if (!entry.landed) land(entry)
    pivot.visible = true
    pivot.position.set(x, y, 0)
    // La fléchette vibre en se plantant, puis s'immobilise.
    const age = now - entry.start - entry.duration
    const wobble = calm || age > WOBBLE_S ? 0 : 0.1 * Math.exp(-age * 7) * Math.sin(age * 58)
    const lean = (((entry.impact.x * 7.3 + entry.impact.y * 3.1) % 10) / 10) * 0.12
    pivot.rotation.set(-TILT + wobble, lean + wobble * 0.4, 1.4 + lean * 4)
    if (age < WOBBLE_S + 0.1) renderer.shadowMap.needsUpdate = true
  }

  /* ---------- Réalisation ---------- */

  function startReplay() {
    const last = darts.at(-1)
    if (!last || calm || replayStart !== null) return
    replayStart = now
    last.start = now + REPLAY.throwAt
    last.duration = REPLAY.flight
    last.landed = false
    decor.cheerUntil(now + REPLAY.end + 1)
    if (!benching) events.onReplay(true)
  }

  function endReplay() {
    if (replayStart === null) return
    replayStart = null
    decor.cheerUntil(now)
    const last = darts.at(-1)
    if (last) {
      // Coupé en plein vol : la fléchette est déjà plantée, sans second impact.
      last.start = now - WOBBLE_S
      last.duration = 0
      last.landed = true
      renderer.shadowMap.needsUpdate = true
    }
    if (!benching) events.onReplay(false)
  }

  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  function moveCamera() {
    camera.position.copy(facePosition)
    lookAt.set(0, FACE_Y, 0)
    const last = darts.at(-1)
    if (replayStart !== null && last) {
      const t = now - replayStart
      const x = last.impact.x * MM
      const y = last.impact.y * MM
      const side = x >= 0 ? -1 : 1
      if (t >= REPLAY.end) endReplay()
      else if (t < REPLAY.cut) {
        // Plan serré de côté, qui se rapproche pendant le vol.
        const k = THREE.MathUtils.smoothstep(t, 0, REPLAY.cut)
        from.set(x + side * 4.4, y - 1.7, 5.4)
        to.set(x + side * 2.3, y - 0.55, 2.7)
        camera.position.lerpVectors(from, to, k)
        lookAt.set(x, y + 0.1, THREE.MathUtils.lerp(1.4, 0.35, k))
      } else {
        // Coupe : plan large depuis le public, puis retour de face.
        const k = THREE.MathUtils.smootherstep(t, REPLAY.cut, REPLAY.end)
        from.set(side * 5.2, -0.9, facePosition.z * 1.18)
        camera.position.lerpVectors(from, facePosition, k)
      }
    }
    camera.lookAt(lookAt)
    camera.updateMatrixWorld()
  }

  /* ---------- Boucle ---------- */

  let aimedKey = ''
  function aim() {
    if (autopilotStart !== null) {
      const t = now - autopilotStart
      const reach = Math.min(view.width, view.height) * 0.3
      cursor = {
        x: view.width / 2 + Math.sin(t * 2.3) * reach,
        y: view.height * 0.45 + Math.sin(t * 3.1) * reach,
      }
    }
    const point = cursor && replayStart === null ? onBoard(cursor.x, cursor.y) : null
    const lensOn = point !== null && Math.hypot(point.x, point.y) < LENS_REACH
    const dart = lensOn && cursor ? (impactAt(cursor.x, cursor.y)?.dart ?? null) : null
    face.highlight(dart)
    canvas.style.cursor = lensOn ? 'none' : ''
    if (!benching) {
      const aimed =
        dart && cursor ? `${dart.sector}:${dart.mult}:${cursor.x}:${cursor.y}` : 'dehors'
      if (aimed !== aimedKey) {
        aimedKey = aimed
        events.onAim(dart, cursor?.x ?? 0, (cursor?.y ?? 0) + LENS_SIZE / 2)
      }
    }
    return lensOn ? cursor : null
  }

  renderer.setAnimationLoop((time: number) => {
    const next = time / 1000
    const delta = (next - now) * 1000
    now = next
    if (delta > 0) {
      sampler?.push(delta)
      recent.push(delta)
      if (recent.length > 60) recent.shift()
    }

    moveCamera()
    for (const entry of darts) moveDart(entry)
    decor.update(now)
    const lensAt = aim()

    if (lensAt) {
      face.surface.receiveShadow = false
      lens.capture(renderer, scene, camera, lensAt, view)
      face.surface.receiveShadow = true
    }
    renderer.clear()
    renderer.render(scene, camera)
    if (lensAt) lens.draw(renderer)
  })

  function clear() {
    endReplay()
    for (const dart of darts) remove(dart)
    darts = []
  }

  /** Déroule la même scène dans les trois réglages. Null si la page a été masquée. */
  async function bench(onLevel: (level: Level) => void): Promise<BenchLine[] | null> {
    const before = level
    let interrupted = false
    const onHidden = () => {
      interrupted = true
    }
    document.addEventListener('visibilitychange', onHidden)
    benching = true
    events.onAim(null, 0, 0)
    const lines: BenchLine[] = []
    for (const tested of LEVELS) {
      if (interrupted || disposed) break
      onLevel(tested)
      clear()
      setLevel(tested)
      await wait(700)

      autopilotStart = now
      sampler = []
      for (const x of [-12, 0, 12]) {
        await wait(700)
        if (disposed) return null
        plant({ dart: { sector: 20, mult: 3 }, x, y: 103 }, '#ffd23f')
      }
      await wait(1200)
      const aiming = frameReport(sampler)

      autopilotStart = null
      cursor = null
      startReplay()
      sampler = []
      await wait(REPLAY.end * 1000)
      const replay = frameReport(sampler)
      sampler = null
      lines.push({ level: tested, aiming, replay })
    }
    document.removeEventListener('visibilitychange', onHidden)
    if (disposed) return null
    clear()
    benching = false
    setLevel(before)
    return interrupted ? null : lines
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  setLevel('complet')

  return {
    gpu,
    resolution: () => `${canvas.width} × ${canvas.height}`,
    fps: () => {
      if (recent.length === 0) return 0
      return Math.round(1000 / (recent.reduce((sum, d) => sum + d, 0) / recent.length))
    },
    setLevel,
    plant,
    undo: () => {
      endReplay()
      const last = darts.pop()
      if (last) remove(last)
    },
    clear,
    replay: startReplay,
    bench,
    dispose: () => {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      clear()
      witness.dispose()
      kit.dispose()
      lens.dispose()
      environment.dispose()
      key.dispose()
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        object.geometry.dispose()
        for (const material of [object.material].flat() as THREE.MeshStandardMaterial[]) {
          material.map?.dispose()
          material.dispose()
        }
      })
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
