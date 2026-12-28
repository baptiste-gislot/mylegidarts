import * as THREE from 'three'
import type { BoardId } from '@/lib/rewards'
import { FACE_LOOKS, STUDIO_FACE } from './boardLooks'
import { buildDecor } from './decor'
import { buildFace } from './face'
import { dismantle, roomEnvironment } from './room'

const [WIDTH, HEIGHT] = [480, 288]

/** Une cible gagnée, ou celle du plateau. */
export type Photographed = BoardId | 'plateau'

/** Les photos déjà prises, gardées tant que l'app reste ouverte. */
const album = new Map<Photographed, string>()

export const boardPhotoOf = (board: Photographed): string | undefined => album.get(board)

/** Photographie les cibles dans leur salle, une à une ; rend la main entre deux. */
export async function photographBoards(
  boards: Photographed[],
  onPhoto: () => void,
  cancelled: () => boolean,
): Promise<void> {
  await document.fonts.ready
  const missing = boards.filter((board) => !album.has(board))
  if (missing.length === 0 || cancelled()) return
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.setSize(WIDTH, HEIGHT, false)
  const scene = new THREE.Scene()
  const environment = roomEnvironment(renderer)
  scene.environment = environment.texture
  const key = new THREE.SpotLight('#fff3da', 3.4, 0, 0.36, 0.5, 0)
  key.position.set(-2.8, 5, 9.5)
  const family =
    getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif'
  const face = buildFace(family)
  const decor = buildDecor(null)
  decor.hideCrowd(true)
  scene.add(key, key.target, face.group, decor.group)
  const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.1, 60)
  camera.position.z = 12.4
  try {
    for (const board of missing) {
      await new Promise((resolve) => setTimeout(resolve))
      if (cancelled()) return
      if (album.has(board)) continue
      const own = board === 'plateau' ? null : board
      face.dress(own ? FACE_LOOKS[own] : STUDIO_FACE)
      const room = decor.dress(own)
      scene.background = new THREE.Color(room?.dusk ?? '#060a1c')
      scene.environmentIntensity = 0.42 * (room?.ambient ?? 1)
      key.color.set(room?.key.color ?? '#fff3da')
      key.intensity = 3.4 * (room?.key.power ?? 1)
      decor.update(performance.now() / 1000)
      renderer.render(scene, camera)
      const photo = await new Promise<Blob | null>((resolve) =>
        renderer.domElement.toBlob(resolve, 'image/webp', 0.9),
      )
      if (photo) album.set(board, URL.createObjectURL(photo))
      if (cancelled()) return
      onPhoto()
    }
  } finally {
    environment.dispose()
    dismantle(scene, renderer)
  }
}
