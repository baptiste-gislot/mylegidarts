'use client'

import { useEffect, useReducer } from 'react'
import type { MedalLook } from './medals'

type Photos = typeof import('./medal3d/photos')
/** Le module 3D, une fois chargé ; il garde les photos d'une page à l'autre. */
let photos: Photos | null = null

/** Les photos des médailles, qui arrivent une à une ; undefined tant qu'une manque. */
export function useMedalPhotos(looks: MedalLook[]): (look: MedalLook) => string | undefined {
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const wanted = JSON.stringify(looks)
  useEffect(() => {
    let cancelled = false
    const develop = async () => {
      photos ??= await import('./medal3d/photos')
      if (!cancelled) await photos.photograph(JSON.parse(wanted), refresh, () => cancelled)
    }
    // Sans 3D, les icônes à plat restent en place.
    void develop().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [wanted])
  return (look) => photos?.photoOf(look)
}
