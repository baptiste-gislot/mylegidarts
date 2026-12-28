import * as THREE from 'three'
import { type Rare, stockSkin } from '@/lib/dartSkins'
import { createDartKit } from './dartModel'
import { dismantle, roomEnvironment } from './room'

const [WIDTH, HEIGHT] = [400, 240]

/** Les photos déjà prises, gardées tant que l'app reste ouverte. */
const album = new Map<Rare, string>()

export const dartPhotoOf = (rare: Rare): string | undefined => album.get(rare)

/**
 * Photographie les modèles rares un à un, avec un seul rendu pour tous, cadré
 * sur le fût et les ailettes. Rend la main entre deux.
 */
export async function photographDarts(
  rares: Rare[],
  onPhoto: () => void,
  cancelled: () => boolean,
): Promise<void> {
  const missing = rares.filter((rare) => !album.has(rare))
  if (missing.length === 0) return
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.setSize(WIDTH, HEIGHT, false)
  const scene = new THREE.Scene()
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.5
  const key = new THREE.DirectionalLight('#fff3da', 1.9)
  key.position.set(-2, 3, 4)
  const rim = new THREE.DirectionalLight('#7f9bff', 2)
  rim.position.set(3, -1, -2)
  scene.add(key, rim)
  const camera = new THREE.PerspectiveCamera(20, WIDTH / HEIGHT, 0.1, 10)
  camera.position.z = 1.62
  const stand = new THREE.Group()
  stand.rotation.set(0.12, Math.PI / 2 - 0.36, 0.2, 'ZXY')
  scene.add(stand)
  const kit = createDartKit()
  try {
    for (const rare of missing) {
      await new Promise((resolve) => setTimeout(resolve))
      if (cancelled()) return
      if (album.has(rare)) continue
      const { pivot } = kit.build({ ...stockSkin(0), rare })
      pivot.position.z = -1.12
      // Une ailette bien à plat, les deux autres presque de profil.
      pivot.rotation.z = Math.PI / 4 - 0.3
      stand.add(pivot)
      renderer.render(scene, camera)
      const taken = new Promise<Blob | null>((resolve) => renderer.domElement.toBlob(resolve))
      stand.remove(pivot)
      kit.keepOnly(rare)
      const photo = await taken
      if (photo) album.set(rare, URL.createObjectURL(photo))
      if (cancelled()) return
      onPhoto()
    }
  } finally {
    kit.dispose()
    environment.dispose()
    dismantle(scene, renderer)
  }
}
