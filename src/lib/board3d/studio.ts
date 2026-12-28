import * as THREE from 'three'
import type { DartSkin } from '@/lib/dartSkins'
import { createDartKit, type DartModel } from './dartModel'
import { dismantle, roomEnvironment } from './room'

export interface Studio {
  show: (skin: DartSkin) => void
  dispose: () => void
}

/** Milieu de la fléchette, de la pointe au bout des ailettes. */
const MIDDLE = 0.72
/** La fléchette fait un tour sur elle-même en dix secondes. */
const SPIN = (Math.PI * 2) / 10
/** Longueur à faire tenir dans la largeur, marge comprise. */
const SPAN = 1.95
const FOV = 24

/** Une fléchette seule sous les projecteurs, qui tourne lentement sur son axe. */
export function createStudio(container: HTMLElement, onLost: () => void): Studio {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  const canvas = renderer.domElement
  container.append(canvas)

  const scene = new THREE.Scene()
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.45
  const key = new THREE.DirectionalLight('#fff3da', 1.7)
  key.position.set(-2, 3, 4)
  const rim = new THREE.DirectionalLight('#7f9bff', 2.2)
  rim.position.set(3, -1, -2)
  scene.add(key, rim)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30)
  const kit = createDartKit()
  /** Pointe à gauche, ailettes à droite et un peu vers nous. */
  const stand = new THREE.Group()
  stand.rotation.set(0.16, Math.PI / 2 - 0.42, 0)
  const axle = new THREE.Group()
  stand.add(axle)
  scene.add(stand)

  let model: DartModel | null = null
  let turn = 0.4
  /** Élan donné par un changement de modèle, qui s'amortit. */
  let push = 0
  let seenAt = 0

  function resize() {
    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    camera.aspect = width / height
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    camera.position.z = Math.max(SPAN / 2 / half / camera.aspect, 0.62 / 2 / half) + 0.5
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }

  function frame(time: number) {
    const delta = Math.min(0.05, (time - seenAt) / 1000)
    seenAt = time
    push *= Math.exp(-delta * 3.2)
    turn += delta * (SPIN + push)
    axle.rotation.z = turn
    stand.position.y = Math.sin(time / 1400) * 0.025
    renderer.render(scene, camera)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  // Hors de l'écran, la fléchette ne tourne pas.
  const watcher = new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting && !calm ? frame : null)
  })
  watcher.observe(container)
  let disposed = false
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (!disposed) onLost()
  })

  return {
    show: (skin) => {
      if (model) {
        axle.remove(model.pivot)
        model.dispose()
        push = 9
      }
      model = kit.build(skin, 0, 1)
      model.pivot.position.z = -MIDDLE
      axle.add(model.pivot)
      axle.rotation.z = turn
      renderer.render(scene, camera)
    },
    dispose: () => {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      watcher.disconnect()
      model?.dispose()
      kit.dispose()
      environment.dispose()
      dismantle(scene, renderer)
      canvas.remove()
    },
  }
}
