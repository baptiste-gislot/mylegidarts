import * as THREE from 'three'
import type { Mood } from '@/lib/calendar'
import { type DartSkin, skinColor, stockSkin } from '@/lib/dartSkins'
import type { Prank } from '@/lib/eggs'
import { type FrameReport, frameReport } from '@/lib/frameStats'
import { dartAt, FLIGHT_MS, type Impact } from '@/lib/realBoard'
import type { BoardId, Gear, ImpactId, Outfit } from '@/lib/rewards'
import { type Dart, dartValue } from '@/lib/scoring'
import { FACE_LOOKS, STUDIO_FACE } from './boardLooks'
import { createDartKit, type DartModel } from './dartModel'
import { buildDecor } from './decor'
import { buildFace } from './face'
import { buildImpactFx } from './impactFx'
import { buildPageants, type PageantId } from './pageants'
import { dismantle, roomEnvironment } from './room'
import { MM } from './units'

/** Les réglages d'image, du plus riche au plus léger. */
export const LEVELS = ['complet', 'allégé', 'minimal'] as const
export type Level = (typeof LEVELS)[number]

export type Ceremony = 'entree' | 'sacre' | 'pique'

/** Qui tient la vedette d'un temps fort, et la mise en scène qu'il a gagnée. */
export interface Star extends Pick<Outfit, 'skin'> {
  /** Sa cible habille la salle le temps de la cérémonie. */
  board?: BoardId | null
  style?: PageantId | null
}

export interface BenchLine {
  level: Level
  /** Saisie : le curseur balaie la cible pendant que trois fléchettes se plantent. */
  aiming: FrameReport | null
  /** Ralenti : caméra en mouvement, au plus près puis en plan large. */
  replay: FrameReport | null
  /** Passage de main : la salle change trois fois de suite. */
  change: FrameReport | null
}

export interface StageOptions {
  /** Reçoit l'image, sur toute sa surface. */
  container: HTMLElement
  /** Zone réservée à la cible, où l'on vise ; le décor déborde tout autour. */
  region: HTMLElement
  /** Passe de lui-même au décor plus léger si l'image saccade. */
  adaptive?: boolean
  /** Décor d'attente : la caméra flâne d'un plan à l'autre, à cadence réduite. */
  ambient?: boolean
  /** L'habillage du jour : Noël, Halloween… */
  mood?: Mood | null
  /** Le segment sous le curseur, et où le nommer à l'écran. Null hors de la cible. */
  onAim: (dart: Dart | null, x: number, y: number) => void
  onPick: (impact: Impact) => void
  /** La pointe touche la cible. */
  onHit?: (impact: Impact) => void
  onReplay?: (running: boolean) => void
  /** Le pilote graphique a lâché la page. */
  onLost: () => void
}

export interface Stage {
  gpu: string
  resolution: () => string
  /** Images par seconde sur la dernière seconde. */
  fps: () => number
  setLevel: (level: Level) => void
  /**
   * Met la cible dans cet état : les nouvelles fléchettes arrivent en vol
   * (sauf `instant`), celles qui n'y sont plus sont retirées. Chacune fait
   * l'effet d'impact de qui la lance.
   */
  show: (
    impacts: Impact[],
    thrown: Pick<Outfit, 'skin'> & Partial<Outfit>,
    instant?: boolean,
  ) => void
  /** Même chose pour les fléchettes d'un fantôme : translucides, sans bruit ni ralenti. */
  haunt: (impacts: Impact[], skin: DartSkin, instant?: boolean) => void
  /**
   * La main passe : la caméra se décale puis revient de face, le plateau
   * s'éclaire. Si le suivant a sa cible, la salle change dans le noir, à mi-chemin.
   */
  handOver: (outfit: Outfit) => void
  /** Fabrique d'avance ce que portent ces joueurs : s'en servir ne coûte plus rien. */
  prepare: (gears: Partial<Gear>[]) => Promise<void>
  /** Met aussitôt cette cible en place, sa salle avec ; null rend celle du plateau. */
  dress: (board: BoardId | null) => void
  /** Rejoue la dernière fléchette plantée, façon réalisation TV. Faux si rien à rejouer. */
  replay: () => boolean
  /** Rend l'image à la partie avant la fin du ralenti. */
  cutReplay: () => void
  /**
   * Les temps forts : « entree » traverse la salle éteinte jusqu'à la cible, qui
   * s'allume et finit de face, prête à jouer ; « sacre » tourne autour de la cible
   * dans la couleur des fléchettes du vainqueur ; « pique » cadre une fléchette du dernier qui se
   * décroche. Null rend la salle à la partie.
   */
  ceremony: (kind: Ceremony | null, star?: Star) => void
  /** Un clin d'œil du plateau, qui finit toujours cible en place ; null l'interrompt. */
  prank: (kind: Prank | null) => void
  /** Rendu en gros pixels ; la visée garde toute sa précision. */
  setRetro: (on: boolean) => void
  /** Passe au plan suivant du décor d'attente. */
  shot: (index: number) => void
  /** Hors de l'écran, le plateau ne se dessine plus. */
  pause: (on: boolean) => void
  bench: (onLevel: (level: Level) => void) => Promise<BenchLine[] | null>
  dispose: () => void
}

interface PlantedDart {
  model: DartModel
  impact: Impact
  start: number
  duration: number
  landed: boolean
  /** Une fléchette de fantôme. */
  spectral: boolean
  effect: ImpactId | null
}

const FOV = 28
/** Diamètre à faire tenir dans la zone de la cible : le cadre lumineux et une marge. */
const FRAME_SIZE = 5.65
/** Inclinaison d'une fléchette plantée, empennage vers le haut. */
const TILT = 0.34
const FLIGHT_S = FLIGHT_MS / 1000
/** Le fantôme lance un souffle après le joueur. */
const GHOST_LAG_S = 0.14
/** Durée du retrait d'une fléchette. */
const RETIRE_S = 0.3
/** Durée du mouvement de caméra entre deux tours. */
const HANDOVER_S = 1.2
/** À ce point du mouvement, la salle est noire : c'est là qu'elle change. */
const DARK_AT = 0.42
const WOBBLE_S = 0.7
/** Au-delà de la cible, le curseur redevient une flèche ordinaire. */
const AIM_REACH = 2.45
/** Écart entre le curseur et le nom du segment visé, en pixels. */
const LABEL_GAP = 30

/** Éclairage du plateau : le projecteur de la cible et la lumière de la salle. */
const KEY_LIGHT = 3.4
const ROOM_LIGHT = 0.42

const DUSK = '#060a1c'

/** L'entrée d'un joueur : durée de la traversée, et moment où la cible s'allume. */
const ENTRANCE_S = 4
const ENTRANCE_LIT = [2.3, 3.3] as const

/** Les plans du décor d'attente : de et vers où dérive la caméra, et ce qu'elle regarde. */
type Point = [x: number, y: number, z: number]
const SHOTS: { from: Point; to: Point; look: Point }[] = [
  { from: [-4.6, -0.9, 11], to: [-1.4, 0.2, 10], look: [0, 0, 0] },
  { from: [3.4, -0.4, 5.8], to: [2.2, 0.5, 4.6], look: [0, 0.75, 0] },
  { from: [4.8, -1.5, 9.4], to: [2.4, -1, 11.4], look: [0, 0, 0] },
  { from: [-3.2, 2, 5.6], to: [-2, 1.3, 6.4], look: [0, 0.4, 0] },
]
const SHOT_S = 14
/** Une image toutes les 30 ms au plus en attente : le poste y passe des heures. */
const AMBIENT_FRAME_S = 0.03

/** Durée du mouvement de caméra du sacre, et intervalle entre deux ondes de lumière. */
const CROWN_S = 9
const CROWN_PULSE_S = 0.8
/** La fléchette du dernier : plantée sous le double 3, elle tient, glisse, puis tombe. */
const SLIP = { spot: { sector: 0, mult: 1, x: 4, y: -186 } as Impact, holds: 1.5, slides: 0.6 }

/** Durée d'un clin d'œil du plateau. */
const PRANK_S = 3.2
/** Trois éclairs de photographe, assez espacés pour ne pas clignoter. */
const FLASHES = [0.3, 0.95, 1.7]
const KEY_COLOR = '#fff3da'
const RETRO_RATIO = 0.22

const REPLAY = { throwAt: 0.45, flight: 1.5, cut: 2.75, end: 4.5 }

/** Les cibles que le test de fluidité enchaîne : les plus chargées. */
const BENCH_BOARDS: BoardId[] = ['volcan', 'horlogerie', 'finale']

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Le décor trop lourd pour ce poste reste écarté d'une partie à l'autre. */
let rememberedLevel: Level = 'complet'

const sameSpot = (a: Impact, b: Impact) =>
  a.x === b.x && a.y === b.y && a.sector === b.sector && a.mult === b.mult

export function createStage(options: StageOptions): Stage {
  const { container, region } = options
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  })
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
  const dusk = new THREE.Color(DUSK)
  const backdrop = dusk.clone()
  scene.background = backdrop
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = ROOM_LIGHT

  const key = new THREE.SpotLight(KEY_COLOR, KEY_LIGHT, 0, 0.36, 0.5, 0)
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
  const decor = buildDecor(options.mood ?? null)
  /** La cible et ses fléchettes, d'un bloc : c'est ce que les clins d'œil bousculent. */
  const rig = new THREE.Group()
  rig.add(face.group)
  const fx = buildImpactFx()
  rig.add(fx.group)
  const pageants = buildPageants()
  scene.add(rig, decor.group, pageants.group)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)
  const facePosition = new THREE.Vector3(0, 0, 13)
  const lookAt = new THREE.Vector3()

  const kit = createDartKit()
  // Des fléchettes témoins (unie, peinte, irisée, brumeuse, translucide) gardent les shaders
  // compilés : pas d'à-coup au premier lancer.
  const witnesses = [
    kit.build(stockSkin(0)),
    kit.build({ ...stockSkin(0), rare: 'damier' }),
    kit.build({ ...stockSkin(0), rare: 'hologramme' }),
    kit.build({ ...stockSkin(0), rare: 'spectre' }),
    kit.build(stockSkin(0), true),
  ]
  for (const witness of witnesses) scene.add(witness.pivot)
  renderer.compile(scene, camera)
  for (const witness of witnesses) witness.pivot.visible = false

  const view = { width: 1, height: 1 }
  /** Centre de la zone de la cible, en pixels. */
  const focus = { x: 0.5, y: 0.5, size: 1 }
  let level: Level = 'complet'
  let darts: PlantedDart[] = []
  let ghosts: PlantedDart[] = []
  let leaving: { dart: PlantedDart; start: number }[] = []
  let cursor: { x: number; y: number } | null = null
  let replayStart: number | null = null
  let sampler: number[] | null = null
  let autopilotStart: number | null = null
  let benching = false
  let disposed = false
  let now = performance.now() / 1000
  const recent: number[] = []

  let retro = false
  const pixelRatio = () => {
    if (retro) return RETRO_RATIO
    return level === 'complet' ? Math.min(window.devicePixelRatio, 2) : 1
  }

  function resize() {
    view.width = Math.max(1, container.clientWidth)
    view.height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(pixelRatio())
    renderer.setSize(view.width, view.height)
    camera.aspect = view.width / view.height
  }

  /** Suit la zone de la cible dans la page : redimensionnement, défilement. */
  function measureFocus() {
    const frame = canvas.getBoundingClientRect()
    const box = region.getBoundingClientRect()
    focus.x = box.left - frame.left + box.width / 2
    focus.y = box.top - frame.top + box.height / 2
    focus.size = Math.max(1, Math.min(box.width, box.height))
    const seen = (FRAME_SIZE * view.height) / focus.size
    facePosition.z = seen / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  }

  /** Décale l'image pour poser la cible au centre de sa zone (1) ou de l'écran (0). */
  function frameOn(share: number) {
    camera.setViewOffset(
      view.width,
      view.height,
      (view.width / 2 - focus.x) * share,
      (view.height / 2 - focus.y) * share,
      view.width,
      view.height,
    )
  }

  function setLevel(next: Level) {
    level = next
    recent.length = 0
    decor.showExtras(level === 'complet')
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
    return dart && { ...dart, ...mm }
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
    // Le navigateur arrondit la position d'un clic au pixel : on garde celle du
    // survol, pour compter exactement le segment allumé. Si les deux
    // s'écartent davantage, le survol est périmé : c'est le clic qui compte.
    const at = local(event)
    const hovered = cursor && Math.hypot(cursor.x - at.x, cursor.y - at.y) < 2 ? cursor : at
    const { x, y } = hovered
    const impact = impactAt(x, y)
    if (impact) options.onPick(impact)
  }
  const onContextLost = (event: Event) => {
    event.preventDefault()
    if (!disposed) options.onLost()
  }
  region.addEventListener('pointermove', onMove)
  region.addEventListener('pointerleave', onLeave)
  region.addEventListener('click', onClick)
  canvas.addEventListener('webglcontextlost', onContextLost)

  /* ---------- Fléchettes ---------- */

  function plant(
    impact: Impact,
    skin: DartSkin,
    instant = calm,
    spectral = false,
    effect: ImpactId | null = null,
  ): PlantedDart {
    const model = kit.build(skin, spectral)
    rig.add(model.pivot)
    return {
      model,
      impact,
      start: instant ? now - WOBBLE_S : now + (spectral ? GHOST_LAG_S : 0),
      duration: instant ? 0 : FLIGHT_S,
      landed: instant && !calm,
      spectral,
      effect,
    }
  }

  function remove(dart: PlantedDart) {
    rig.remove(dart.model.pivot)
    renderer.shadowMap.needsUpdate = true
  }

  /** Retire une fléchette de la cible : elle repart d'où elle venait. */
  function retire(dart: PlantedDart) {
    if (calm) remove(dart)
    else leaving.push({ dart, start: now })
  }

  function moveLeaving() {
    for (const { dart, start } of leaving) {
      const t = (now - start) / RETIRE_S
      const { pivot } = dart.model
      pivot.visible = true
      pivot.position.set(dart.impact.x * MM, dart.impact.y * MM - t * t * 2.2, t * t * 9)
      if (t >= 1) remove(dart)
    }
    leaving = leaving.filter(({ start }) => now - start < RETIRE_S)
    if (leaving.length > 0) renderer.shadowMap.needsUpdate = true
  }

  /** Garde les fléchettes encore demandées, retire les autres ; dit celles qui manquent. */
  function reconcile(planted: PlantedDart[], impacts: Impact[]) {
    const missing = [...impacts]
    const kept: PlantedDart[] = []
    for (const dart of planted) {
      const i = missing.findIndex((impact) => sameSpot(impact, dart.impact))
      if (i === -1) retire(dart)
      else {
        missing.splice(i, 1)
        kept.push(dart)
      }
    }
    return { kept, missing }
  }

  const show: Stage['show'] = (impacts, { skin, impact: effect = null }, instant = false) => {
    endReplay()
    const { kept, missing } = reconcile(darts, impacts)
    // Une fléchette arrive : la caméra est aussitôt de face.
    if (missing.length > 0) handOverStart = null
    darts = [
      ...kept,
      ...missing.map((impact) => plant(impact, skin, instant || calm, false, effect)),
    ]
  }

  function haunt(impacts: Impact[], skin: DartSkin, instant = false) {
    const { kept, missing } = reconcile(ghosts, impacts)
    ghosts = [...kept, ...missing.map((impact) => plant(impact, skin, instant || calm, true))]
  }

  function land(entry: PlantedDart) {
    entry.landed = true
    if (entry.spectral) return
    const dart = entry.impact
    if (dart.sector !== 0) {
      const color = dart.sector === 25 || dart.mult === 3 ? '#ffd23f' : '#5f7dff'
      decor.pulse(color, Math.min(1.2, 0.3 + dartValue(dart) / 60), now)
    }
    if (entry.effect && !calm) {
      fx.fire(entry.effect, dart.x * MM, dart.y * MM, now, level !== 'complet')
    }
    if (!benching) options.onHit?.(entry.impact)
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

  /** De quel côté filmer : là où les fléchettes déjà plantées ne masquent pas la dernière. */
  function replaySide(last: PlantedDart): 1 | -1 {
    const others = darts.filter((dart) => dart !== last)
    if (others.length === 0) return last.impact.x >= 0 ? -1 : 1
    const middle = others.reduce((sum, { impact }) => sum + impact.x, 0) / others.length
    return last.impact.x >= middle ? 1 : -1
  }

  function startReplay() {
    const last = darts.at(-1)
    if (!last || calm || replayStart !== null) return false
    replayStart = now
    last.start = now + REPLAY.throwAt
    last.duration = REPLAY.flight
    last.landed = false
    decor.cheerUntil(now + REPLAY.end + 1)
    if (!benching) options.onReplay?.(true)
    return true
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
    if (!benching) options.onReplay?.(false)
  }

  let finale: {
    kind: Ceremony
    color: string
    start: number
    pulsed: number
    style: PageantId | null
  } | null = null
  let slipping: PlantedDart | null = null

  /** L'éclairage de la salle en place, 1 pour celui du plateau. */
  let rest = { key: 1, ambient: 1, color: KEY_COLOR }

  /** Allume la cible, de la pénombre (0) au plein feu (1). */
  function light(share: number) {
    key.intensity = KEY_LIGHT * rest.key * THREE.MathUtils.lerp(0.04, 1, share)
    scene.environmentIntensity = ROOM_LIGHT * rest.ambient * THREE.MathUtils.lerp(0.25, 1, share)
  }

  /** La cible en place, et celle qui attend le noir pour entrer. */
  let worn: BoardId | null = null
  let coming: BoardId | null | undefined
  /** La cible du joueur dont c'est le tour, à remettre après une cérémonie. */
  let home: BoardId | null = null

  function dress(board: BoardId | null) {
    home = board
    wear(board)
  }

  function wear(board: BoardId | null) {
    coming = undefined
    blackout(1)
    if (board === worn) return
    worn = board
    face.dress(board ? FACE_LOOKS[board] : STUDIO_FACE)
    const room = decor.dress(board)
    dusk.set(room?.dusk ?? DUSK)
    backdrop.copy(dusk)
    rest = {
      key: room?.key.power ?? 1,
      ambient: room?.ambient ?? 1,
      color: room?.key.color ?? KEY_COLOR,
    }
    key.color.set(rest.color)
    light(1)
    renderer.shadowMap.needsUpdate = true
  }

  /** Éteint toute la salle (0), le temps d'en changer, puis la rallume (1). */
  function blackout(share: number) {
    light(share)
    decor.dim(share)
    backdrop.copy(dusk).multiplyScalar(share)
  }

  /** La salle s'éteint, change à mi-chemin, se rallume. */
  function moveDressing() {
    if (handOverStart === null) {
      if (coming !== undefined) wear(coming)
      else if (!relit) blackout(1)
      relit = true
      return
    }
    const t = (now - handOverStart) / HANDOVER_S
    if (coming !== undefined) {
      if (t < DARK_AT) {
        blackout(1 - THREE.MathUtils.smoothstep(t, 0.08, DARK_AT))
        return
      }
      wear(coming)
      relit = false
    }
    if (relit) return
    const share = THREE.MathUtils.smoothstep(t, DARK_AT, 0.9)
    blackout(share)
    if (share === 1) relit = true
  }
  let relit = true

  function handOver({ skin, board }: Outfit) {
    if (!calm) handOverStart = now
    home = board
    if (board !== worn) coming = board
    decor.pulse(skinColor(skin), 0.55, now)
  }

  async function prepare(gears: Partial<Gear>[]) {
    const boards = new Set(gears.flatMap(({ board }) => board ?? []))
    const effects = new Set(gears.flatMap(({ impact }) => impact ?? []))
    const styles = new Set(
      gears.flatMap(({ entrance, crown }) => [entrance ?? [], crown ?? []].flat()),
    )
    for (const effect of effects) renderer.initTexture(fx.prepare(effect))
    for (const style of styles)
      for (const image of pageants.prepare(style)) renderer.initTexture(image)
    for (const board of boards) {
      const textures = [...face.prepare(FACE_LOOKS[board]), ...decor.prepare(board)]
      for (const texture of textures) renderer.initTexture(texture)
      // Peindre une salle prend un instant : on rend la main entre deux.
      await wait(0)
      if (disposed) return
    }
    if (boards.size + effects.size + styles.size > 0) renderer.compile(scene, camera)
  }

  function ceremony(kind: Ceremony | null, star: Star = { skin: stockSkin(0) }) {
    const { skin, board, style = null } = star
    endReplay()
    if (kind === null) wear(home)
    else if (board !== undefined) wear(board)
    pageants.play(calm ? null : kind && style, skinColor(skin), now)
    decor.hideCrowd(kind === 'entree' && style === 'tapis')
    if (slipping) remove(slipping)
    slipping = null
    finale = kind && {
      kind,
      color: skinColor(skin),
      start: now,
      pulsed: Number.NEGATIVE_INFINITY,
      style,
    }
    blackout(1)
    if (kind !== 'pique') return
    decor.cheerUntil(now)
    const model = kit.build(skin)
    rig.add(model.pivot)
    slipping = {
      model,
      impact: SLIP.spot,
      start: now,
      duration: 0,
      landed: true,
      spectral: false,
      effect: null,
    }
    // Les fléchettes de la partie laissent la cible au dernier.
    for (const dart of [...darts, ...ghosts]) retire(dart)
    darts = []
    ghosts = []
  }

  /** Ondes de lumière de l'entrée et du sacre, chute de la fléchette pour la pique. */
  function moveCeremony() {
    if (!finale) return
    if (finale.kind === 'entree') {
      if (calm) return
      const age = now - finale.start
      const share = THREE.MathUtils.smoothstep(age, ...ENTRANCE_LIT)
      light(share)
      // Une salle gagnée brille d'elle-même : elle s'éteint avec la cible.
      if (worn) decor.dim(THREE.MathUtils.lerp(0.22, 1, share))
      if (age < ENTRANCE_S) decor.cheerUntil(now + 0.6)
      if (age < ENTRANCE_LIT[1] && now - finale.pulsed > CROWN_PULSE_S) {
        finale.pulsed = now
        decor.pulse(finale.color, 0.8, now)
      }
      return
    }
    if (finale.kind === 'sacre') {
      decor.cheerUntil(now + 1)
      if (!calm && now - finale.pulsed > CROWN_PULSE_S) {
        finale.pulsed = now
        decor.pulse(finale.color, 0.95, now)
      }
      return
    }
    if (!slipping) return
    const { pivot } = slipping.model
    const x = SLIP.spot.x * MM
    const y = SLIP.spot.y * MM
    const age = calm ? 0 : now - slipping.start - SLIP.holds
    const slide = THREE.MathUtils.clamp(age / SLIP.slides, 0, 1)
    const fall = Math.max(0, age - SLIP.slides)
    pivot.position.set(x, y - fall * fall * 6, slide * 0.12 + fall * 0.5)
    // L'empennage pique du nez avant que la pointe ne lâche.
    pivot.rotation.set(-TILT + slide * slide * 0.9 + fall * 3, 0, 1.4)
    if (age < SLIP.slides + 1.5) renderer.shadowMap.needsUpdate = true
  }

  let prank: { kind: Prank; start: number; beat: number } | null = null

  function setPrank(kind: Prank | null) {
    prank = kind && !calm ? { kind, start: now, beat: -1 } : null
    rig.position.set(0, 0, 0)
    rig.rotation.set(0, 0, 0)
    key.color.set(rest.color)
    light(1)
    renderer.shadowMap.needsUpdate = true
  }

  function movePrank() {
    if (!prank) return
    const age = now - prank.start
    const t = age / PRANK_S
    if (t >= 1) {
      setPrank(null)
      return
    }
    const { smootherstep } = THREE.MathUtils
    /** Vrai une fois à chaque nouveau battement. */
    const beat = (index: number) => {
      if (!prank || index <= prank.beat) return false
      prank.beat = index
      return true
    }
    if (prank.kind === 'fuite') {
      // Elle roule hors du champ, puis revient de l'autre côté comme si de rien n'était.
      const x = t < 0.5 ? 13 * smootherstep(t, 0.04, 0.3) : -13 * (1 - smootherstep(t, 0.62, 0.96))
      rig.position.x = x
      rig.rotation.z = -x / 2.25
    } else if (prank.kind === 'roulade') {
      const turn = smootherstep(t, 0.02, 0.62)
      rig.rotation.z = -Math.PI * 2 * turn
      rig.position.y = Math.sin(Math.PI * turn) * 0.22
    } else if (prank.kind === 'panne') {
      const flicker = age < 0.5 ? (Math.sin(age * 38) > 0 ? 0.5 : 0.1) : 0
      light(Math.max(flicker, smootherstep(t, 0.8, 0.98)))
    } else if (prank.kind === 'disco') {
      key.color.setHSL((age * 0.42) % 1, 0.75, 0.68)
      decor.cheerUntil(now + 0.4)
      const index = Math.floor(age / 0.45)
      if (beat(index)) decor.pulse(`hsl(${(index * 67) % 360}, 90%, 60%)`, 0.8, now)
    } else if (prank.kind === 'flashs') {
      decor.cheerUntil(now + 0.4)
      const past = FLASHES.filter((at) => at <= age)
      const since = age - (past.at(-1) ?? -9)
      key.intensity = KEY_LIGHT * rest.key * (1 + 0.9 * Math.exp(-since * 9))
      if (past.length > 0 && beat(past.length)) decor.pulse('#dfe6ff', 0.7, now)
    }
    renderer.shadowMap.needsUpdate = true
  }

  const shot = { index: 0, start: now }
  let handOverStart: number | null = null
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  function moveCamera() {
    measureFocus()
    camera.position.copy(facePosition)
    lookAt.set(0, 0, 0)
    let framing = 1
    const last = darts.at(-1)
    if (replayStart !== null && last) {
      const t = now - replayStart
      const x = last.impact.x * MM
      const y = last.impact.y * MM
      const side = replaySide(last)
      if (t >= REPLAY.end) endReplay()
      else if (t < REPLAY.cut) {
        // Plan serré de côté, qui se rapproche pendant le vol.
        const k = THREE.MathUtils.smoothstep(t, 0, REPLAY.cut)
        framing = 0
        from.set(x + side * 4.4, y - 1.7, 5.4)
        to.set(x + side * 2.3, y - 0.55, 2.7)
        camera.position.lerpVectors(from, to, k)
        lookAt.set(x, y + 0.1, THREE.MathUtils.lerp(1.4, 0.35, k))
      } else {
        // Coupe : plan large depuis le public, puis retour de face.
        const k = THREE.MathUtils.smootherstep(t, REPLAY.cut, REPLAY.end)
        from.set(side * 5.2, -0.9, facePosition.z * 1.18)
        camera.position.lerpVectors(from, facePosition, k)
        framing = k
      }
    } else if (options.ambient) {
      const { from: a, to: b, look } = SHOTS[shot.index % SHOTS.length]
      const k = calm ? 0.5 : Math.min(1, (now - shot.start) / SHOT_S)
      camera.position.lerpVectors(from.set(...a), to.set(...b), k)
      lookAt.set(...look)
    } else if (finale?.kind === 'entree') {
      if (!calm) {
        // Du fond de la salle, par-dessus les têtes, jusqu'à la ligne de tir.
        const k = THREE.MathUtils.smootherstep(now - finale.start, 0, ENTRANCE_S)
        framing = k
        if (finale.style === 'tapis') from.set(0, -1.55, facePosition.z * 1.3)
        else from.set(-4.2, -1.3, facePosition.z * 1.35)
        camera.position.lerpVectors(from, facePosition, k)
      }
    } else if (finale?.kind === 'sacre') {
      const k = calm ? 0.5 : THREE.MathUtils.smoothstep(now - finale.start, -1, CROWN_S)
      camera.position.set(
        THREE.MathUtils.lerp(-5.5, 3.5, k),
        THREE.MathUtils.lerp(-2.2, 0.4, k),
        facePosition.z * THREE.MathUtils.lerp(0.98, 0.86, k),
      )
    } else if (finale?.kind === 'pique') {
      framing = 0
      camera.position.set(1.5, -2.5, 4.4)
      lookAt.set(-0.35, -1.85, 0)
    } else if (handOverStart !== null) {
      const t = (now - handOverStart) / HANDOVER_S
      if (t >= 1) handOverStart = null
      else {
        const swing = Math.sin(Math.PI * THREE.MathUtils.smootherstep(t, 0, 1))
        camera.position.x += swing * 2.6
        camera.position.z += swing * 1.2
      }
    }
    if (prank?.kind === 'secousse') {
      const age = now - prank.start
      const force = 0.34 * Math.exp(-age * 2.6)
      camera.position.x += Math.sin(age * 41) * force
      camera.position.y += Math.sin(age * 53) * force * 0.8
    }
    frameOn(framing)
    camera.lookAt(lookAt)
    camera.updateMatrixWorld()
  }

  /* ---------- Boucle ---------- */

  let aimedKey = ''
  function aim() {
    if (autopilotStart !== null) {
      const t = now - autopilotStart
      const reach = focus.size * 0.36
      cursor = {
        x: focus.x + Math.sin(t * 2.3) * reach,
        y: focus.y + Math.sin(t * 3.1) * reach,
      }
    }
    const point = cursor && replayStart === null && !finale ? onBoard(cursor.x, cursor.y) : null
    const aiming = point !== null && Math.hypot(point.x, point.y) < AIM_REACH
    const dart = aiming && cursor ? impactAt(cursor.x, cursor.y) : null
    face.highlight(dart)
    region.style.cursor = aiming ? 'crosshair' : ''
    if (!benching) {
      const aimed =
        dart && cursor ? `${dart.sector}:${dart.mult}:${cursor.x}:${cursor.y}` : 'dehors'
      if (aimed !== aimedKey) {
        aimedKey = aimed
        options.onAim(dart, cursor?.x ?? 0, (cursor?.y ?? 0) + LABEL_GAP)
      }
    }
  }

  let watched: number[] = []
  /** Toutes les quatre secondes environ, allège le décor si l'image saccade. */
  function adapt(delta: number) {
    watched.push(delta)
    if (watched.length < 240) return
    // Les premières images d'un décor comptent le chargement : on les ignore.
    const report = frameReport(watched.slice(60))
    watched = []
    const lighter = LEVELS[LEVELS.indexOf(level) + 1]
    if (report?.smoothness !== 'saccadé' || !lighter) return
    rememberedLevel = lighter
    setLevel(lighter)
  }

  let drawnAt = 0
  const loop = (time: number) => {
    const next = time / 1000
    const delta = (next - now) * 1000
    now = next
    if (delta > 0) {
      sampler?.push(delta)
      recent.push(delta)
      if (recent.length > 60) recent.shift()
      if (options.adaptive) adapt(delta)
    }
    if (options.ambient && now - drawnAt < AMBIENT_FRAME_S) return
    drawnAt = now

    moveDressing()
    moveCamera()
    for (const entry of darts) moveDart(entry)
    for (const entry of ghosts) moveDart(entry)
    moveLeaving()
    fx.update(now)
    moveCeremony()
    pageants.update(now, level !== 'complet')
    movePrank()
    decor.update(now)
    aim()
    renderer.render(scene, camera)
  }
  renderer.setAnimationLoop(loop)

  function clear() {
    setPrank(null)
    ceremony(null)
    for (const dart of [...darts, ...ghosts]) remove(dart)
    for (const { dart } of leaving) remove(dart)
    darts = []
    ghosts = []
    leaving = []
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
    options.onAim(null, 0, 0)
    const wornBefore = worn
    await prepare(BENCH_BOARDS.map((board) => ({ board })))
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
        darts.push(plant({ sector: 20, mult: 3, x, y: 103 }, stockSkin(0)))
      }
      await wait(1200)
      const aiming = frameReport(sampler)

      autopilotStart = null
      cursor = null
      startReplay()
      sampler = []
      await wait(REPLAY.end * 1000)
      const replay = frameReport(sampler)

      await wait(300)
      if (disposed) return null
      sampler = []
      for (const board of BENCH_BOARDS) {
        handOver({ skin: stockSkin(0), board, impact: null })
        await wait(HANDOVER_S * 1000 + 200)
      }
      const change = frameReport(sampler)
      sampler = null
      dress(null)
      lines.push({ level: tested, aiming, replay, change })
    }
    document.removeEventListener('visibilitychange', onHidden)
    if (disposed) return null
    clear()
    benching = false
    dress(wornBefore)
    setLevel(before)
    return interrupted ? null : lines
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  setLevel(options.adaptive ? rememberedLevel : 'complet')

  return {
    gpu,
    resolution: () => `${canvas.width} × ${canvas.height}`,
    fps: () => {
      if (recent.length === 0) return 0
      return Math.round(1000 / (recent.reduce((sum, d) => sum + d, 0) / recent.length))
    },
    setLevel,
    show,
    haunt,
    handOver,
    prepare,
    dress,
    replay: startReplay,
    cutReplay: endReplay,
    ceremony,
    prank: setPrank,
    setRetro: (on) => {
      retro = on
      canvas.style.imageRendering = on ? 'pixelated' : ''
      resize()
    },
    shot: (index) => {
      shot.index = index
      shot.start = now
    },
    pause: (on) => renderer.setAnimationLoop(on ? null : loop),
    bench,
    dispose: () => {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      clear()
      kit.dispose()
      environment.dispose()
      key.dispose()
      dismantle(scene, renderer)
      region.removeEventListener('pointermove', onMove)
      region.removeEventListener('pointerleave', onLeave)
      region.removeEventListener('click', onClick)
      region.style.cursor = ''
      canvas.remove()
    },
  }
}
