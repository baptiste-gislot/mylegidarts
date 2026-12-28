'use client'

import { useEffect, useReducer } from 'react'
import type { Rare } from './dartSkins'

type Photos = typeof import('./board3d/dartPhotos')
/** Le module 3D, une fois chargé ; il garde les photos d'une page à l'autre. */
let photos: Photos | null = null

/**
 * Les photos des modèles rares, qui arrivent une à une ; undefined tant qu'une
 * manque. Rien ne part avant que `wanted` ne contienne des modèles.
 */
export function useDartPhotos(wanted: Rare[]): (rare: Rare) => string | undefined {
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const list = wanted.join(' ')
  useEffect(() => {
    if (!list) return
    let cancelled = false
    const develop = async () => {
      photos ??= await import('./board3d/dartPhotos')
      if (!cancelled) {
        await photos.photographDarts(list.split(' ') as Rare[], refresh, () => cancelled)
      }
    }
    // Sans 3D, les modèles gardent leur nom et leur couleur.
    void develop().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [list])
  return (rare) => photos?.dartPhotoOf(rare)
}
