import type { MedalLook } from '@/lib/medals'
import { buildMedal, type Medal, medalFonts } from './model'
import { createSet } from './set'

const SIDE = 256

/** Les photos déjà prises, gardées tant que l'app reste ouverte. */
const album = new Map<string, string>()

export const photoOf = (look: MedalLook): string | undefined => album.get(look.key)

/**
 * Photographie les médailles une à une, avec un seul rendu pour toutes : une
 * scène 3D par trophée épuiserait la carte graphique. Rend la main entre deux.
 */
export async function photograph(
  looks: MedalLook[],
  onPhoto: () => void,
  cancelled: () => boolean,
): Promise<void> {
  const missing = looks.filter((look) => !album.has(look.key))
  if (missing.length === 0) return
  const set = createSet()
  set.renderer.setSize(SIDE, SIDE, false)
  /** Gardée jusqu'à la suivante : jetée plus tôt, ses programmes seraient recompilés. */
  let previous: Medal | null = null
  try {
    for (const look of missing) {
      const fonts = await medalFonts(look.icon)
      await new Promise((resolve) => setTimeout(resolve))
      if (cancelled()) return
      if (album.has(look.key)) continue
      const medal = buildMedal(look, fonts)
      medal.object.rotation.set(0.1, -0.42, 0)
      set.scene.add(medal.object)
      set.renderer.render(set.scene, set.camera)
      const taken = new Promise<Blob | null>((resolve) => set.renderer.domElement.toBlob(resolve))
      set.scene.remove(medal.object)
      previous?.dispose()
      previous = medal
      const photo = await taken
      if (photo) album.set(look.key, URL.createObjectURL(photo))
      if (cancelled()) return
      onPhoto()
    }
  } finally {
    previous?.dispose()
    set.dispose()
  }
}
