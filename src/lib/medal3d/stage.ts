import * as THREE from 'three'
import type { MedalLook } from '@/lib/medals'
import { buildMedal, type Medal, medalFonts } from './model'
import { createSet, DISTANCE, FOV } from './set'

export interface MedalStage {
  /** Pose une médaille, prête à être tournée à la main. */
  show: (look: MedalLook) => Promise<void>
  /** Frappe la médaille devant nous ; `onImpact` au moment où elle prend ses couleurs. */
  strike: (look: MedalLook, onImpact: () => void) => Promise<void>
  /** Donne de l'élan : 1 pour un quart de tour environ. */
  nudge: (x: number, y: number) => void
  dispose: () => void
}

export interface MedalStageOptions {
  container: HTMLElement
  /** La main fait tourner la médaille. */
  grab: boolean
  onLost: () => void
}

/** Un tour en neuf secondes, tant que personne n'y a touché. */
const IDLE_SPIN = (Math.PI * 2) / 9
/** Radians par pixel glissé : la largeur de la médaille vaut un demi-tour. */
const GRIP = 0.0095
const MAX_TILT = 1.15
/** Le flan arrive en 620 ms ; le choc tombe à ce moment. */
const APPROACH = 0.62
/** Le temps pour le tour de force de finir de face. */
const SETTLE = 2
const SPARKS = 220

const easeOut = (t: number) => 1 - (1 - t) ** 4

/** La gerbe d'étincelles et l'anneau de choc. */
function createBurst() {
  const speed = Array.from({ length: SPARKS }, (_, i) => {
    const angle = i * 2.399
    // Un autre pas que celui de l'angle, sinon les étincelles s'alignent en spirale.
    const reach = 1.4 + ((i * 0.7549) % 1) * 4.2
    return new THREE.Vector3(
      Math.cos(angle) * reach,
      Math.sin(angle) * reach + 0.9,
      ((i * 0.5698) % 1) * 3 - 0.4,
    )
  })
  const geometry = new THREE.BufferGeometry()
  const places = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3)
  geometry.setAttribute('position', places)
  const glow = new THREE.PointsMaterial({
    color: '#ffd884',
    size: 0.075,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const sparks = new THREE.Points(geometry, glow)
  sparks.frustumCulled = false
  const wave = new THREE.Mesh(
    new THREE.RingGeometry(0.965, 1, 96),
    new THREE.MeshBasicMaterial({
      color: '#fff2c4',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  const group = new THREE.Group()
  group.add(sparks, wave)
  group.visible = false
  return {
    group,
    /** `age` : secondes depuis le choc. */
    play: (age: number) => {
      group.visible = age >= 0 && age < 1.4
      if (!group.visible) return
      for (const [i, v] of speed.entries()) {
        // Freinées par l'air, puis rattrapées par leur poids.
        const travel = (1 - Math.exp(-age * 2.6)) / 2.6
        places.setXYZ(i, v.x * travel * 2, v.y * travel * 2 - age * age * 1.5, v.z * travel)
      }
      places.needsUpdate = true
      glow.opacity = Math.max(0, 1 - age / 1.3)
      const spread = 1 + easeOut(Math.min(1, age / 0.7)) * 2.6
      wave.scale.setScalar(spread)
      wave.material.opacity = Math.max(0, 0.85 - age / 0.7)
    },
    dispose: () => {
      geometry.dispose()
      glow.dispose()
    },
  }
}

/** Une médaille sous les projecteurs : à faire tourner, ou à frapper. */
export function createMedalStage({ container, grab, onLost }: MedalStageOptions): MedalStage {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const set = createSet()
  const { renderer, scene, camera, key } = set
  const canvas = renderer.domElement
  container.append(canvas)
  const burst = createBurst()
  /** Décalé quand le texte occupe un côté de l'image. */
  const place = new THREE.Group()
  const holder = new THREE.Group()
  place.add(holder, burst.group)
  scene.add(place)
  const flash = new THREE.PointLight('#fff0c8', 0, 0, 1)
  flash.position.set(0, 0, 2.6)
  place.add(flash)

  let medal: Medal | null = null
  let yaw = 0
  let pitch = 0.1
  let yawSpeed = 0
  let pitchSpeed = 0
  /** Une fois prise en main, la médaille ne tourne plus d'elle-même : on peut lire son dos. */
  let touched = false
  let held: { id: number; x: number; y: number; at: number } | null = null
  let striking: { since: number | null; onImpact: (() => void) | null } | null = null
  /** Numéro de la dernière médaille demandée : une plus lente ne la remplace pas. */
  let asked = 0
  let seenAt = 0
  let disposed = false

  function render() {
    renderer.render(scene, camera)
  }

  function resize() {
    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    camera.aspect = width / height
    // La médaille tient toujours dans le petit côté.
    const base = DISTANCE / Math.min(1, camera.aspect)
    camera.position.z = grab ? base : base * 1.12
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.position.z
    if (!grab) {
      const wide = camera.aspect > 1.15
      place.position.set(wide ? half * camera.aspect * 0.46 : 0, wide ? half * 0.12 : half * 0.3, 0)
      place.scale.setScalar(wide ? 1.12 : 0.9)
    }
    camera.updateProjectionMatrix()
    render()
  }

  function pose() {
    holder.rotation.set(pitch, yaw, 0)
  }

  function playStrike(time: number) {
    if (!striking) return
    striking.since ??= time
    const t = (time - striking.since) / 1000
    const age = t - APPROACH
    if (age < 0) {
      // Le flan brut fonce vers nous en tournoyant.
      const near = (t / APPROACH) ** 3
      holder.position.z = -14 * (1 - near)
      holder.scale.setScalar(1)
      yaw = -Math.PI * 5 * (1 - t / APPROACH)
      pitch = 0.5 * (1 - near)
    } else {
      if (striking.onImpact) {
        medal?.strike(true)
        striking.onImpact()
        striking.onImpact = null
      }
      // Le choc : elle recule d'un coup, puis finit ses deux tours de face.
      holder.position.z = -1.3 * Math.exp(-age * 5) * Math.cos(age * 11)
      holder.scale.setScalar(1 + 0.12 * Math.exp(-age * 7))
      const spin = easeOut(Math.min(1, age / SETTLE))
      const sway = Math.max(0, age - SETTLE * 0.6)
      yaw = Math.PI * 4 * spin + Math.sin(sway * 1.3) * 0.34 * Math.min(1, sway)
      pitch = 0.06 + Math.sin(age * 1.1) * 0.05
      const shake = 0.09 * Math.exp(-age * 9)
      camera.position.x = Math.sin(age * 95) * shake
      camera.position.y = Math.cos(age * 81) * shake
      // Un reflet balaie le métal.
      key.position.x = -5 + 10 * ((age * 0.42) % 1)
    }
    flash.intensity = age < 0 ? 0 : 60 * Math.exp(-age * 6)
    burst.play(age)
  }

  function frame(time: number) {
    const delta = Math.min(0.05, (time - seenAt) / 1000)
    seenAt = time
    if (striking) playStrike(time)
    else if (!held) {
      const drag = Math.exp(-delta * 2.1)
      yawSpeed *= drag
      pitchSpeed *= drag
      yaw += delta * (yawSpeed + (touched || calm ? 0 : IDLE_SPIN))
      pitch = THREE.MathUtils.clamp(pitch + delta * pitchSpeed, -MAX_TILT, MAX_TILT)
      // L'inclinaison revient d'elle-même, le tour reste où on l'a laissé.
      pitch += (0.1 - pitch) * (1 - Math.exp(-delta * 1.6))
    }
    pose()
    render()
  }

  function onDown(event: PointerEvent) {
    if (held || event.button !== 0) return
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
    touched = true
    yawSpeed = 0
    pitchSpeed = 0
    canvas.setPointerCapture(event.pointerId)
    container.dataset.held = ''
  }
  function onMove(event: PointerEvent) {
    if (held?.id !== event.pointerId) return
    const dx = (event.clientX - held.x) * GRIP
    const dy = (event.clientY - held.y) * GRIP
    const spent = Math.max(0.004, (event.timeStamp - held.at) / 1000)
    yaw += dx
    pitch = THREE.MathUtils.clamp(pitch + dy, -MAX_TILT, MAX_TILT)
    // Une moyenne glissante : l'élan ne dépend pas du dernier pixel.
    yawSpeed = THREE.MathUtils.lerp(yawSpeed, dx / spent, 0.4)
    pitchSpeed = THREE.MathUtils.lerp(pitchSpeed, dy / spent, 0.4)
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
  }
  function onUp(event: PointerEvent) {
    if (held?.id !== event.pointerId) return
    // Relâchée après une pause, ou sans animations : elle reste où elle est.
    if (calm || event.timeStamp - held.at > 90) {
      yawSpeed = 0
      pitchSpeed = 0
    }
    yawSpeed = THREE.MathUtils.clamp(yawSpeed, -16, 16)
    held = null
    delete container.dataset.held
  }
  if (grab) {
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (!disposed) onLost()
  })
  renderer.setAnimationLoop(frame)

  /** Fabrique la médaille demandée ; faux si une autre l'a remplacée entre-temps. */
  async function load(look: MedalLook): Promise<boolean> {
    const ticket = ++asked
    const fonts = await medalFonts(look.icon)
    if (disposed || ticket !== asked) return false
    const next = buildMedal(look, fonts)
    const previous = medal
    if (previous) holder.remove(previous.object)
    medal = next
    holder.add(next.object)
    // L'ancienne part après : les programmes qu'elles partagent restent compilés.
    renderer.compile(scene, camera)
    previous?.dispose()
    return true
  }

  return {
    show: async (look) => {
      if (!(await load(look))) return
      striking = null
      touched = false
      yaw = calm ? 0 : -0.9
      yawSpeed = 0
      pitch = 0.1
    },
    strike: async (look, onImpact) => {
      if (!(await load(look))) return
      if (calm) {
        yaw = -0.25
        onImpact()
        touched = true
        return
      }
      medal?.strike(false)
      holder.position.z = -14
      striking = { since: null, onImpact }
      // Les textures montent sur la carte avant le départ, pas pendant le vol.
      medal?.strike(true)
      renderer.compile(scene, camera)
      render()
      medal?.strike(false)
    },
    nudge: (x, y) => {
      touched = true
      if (calm) {
        yaw += (x * Math.PI) / 2
        return
      }
      // Avec ce frottement, l'élan s'épuise après un quart de tour.
      yawSpeed = (x * Math.PI * 2.1) / 2
      pitchSpeed = y * 4
    },
    dispose: () => {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      medal?.dispose()
      burst.dispose()
      set.dispose()
    },
  }
}
