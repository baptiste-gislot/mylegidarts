import * as THREE from 'three'
import { dismantle, roomEnvironment } from '@/lib/board3d/room'

export const FOV = 26
/** Distance d'où une médaille tient dans l'image, avec un peu d'air. */
export const DISTANCE = 5.4

export interface MedalSet {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** La lumière principale, qu'on déplace pour faire courir un reflet. */
  key: THREE.DirectionalLight
  dispose: () => void
}

/** Le même éclairage pour les photos de la vitrine et pour la médaille en main. */
export function createSet(): MedalSet {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  const scene = new THREE.Scene()
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.75
  const key = new THREE.DirectionalLight('#fff3da', 2.4)
  key.position.set(-2, 3, 4)
  const rim = new THREE.DirectionalLight('#7f9bff', 2)
  rim.position.set(3, -1.5, -2)
  scene.add(key, rim)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40)
  camera.position.z = DISTANCE
  return {
    renderer,
    scene,
    camera,
    key,
    dispose: () => {
      environment.dispose()
      dismantle(scene, renderer)
      renderer.domElement.remove()
    },
  }
}
