'use client'

import { useEffect, useReducer } from 'react'
import type { Photographed } from './board3d/boardPhotos'

type Photos = typeof import('./board3d/boardPhotos')
/** Le module 3D, une fois chargé ; il garde les photos d'une page à l'autre. */
let photos: Photos | null = null

/**
 * Les photos des cibles, qui arrivent une à une ; undefined tant qu'une
 * manque. Rien ne part avant que `wanted` ne contienne des cibles.
 */
export function useBoardPhotos(
  wanted: Photographed[],
): (board: Photographed) => string | undefined {
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const list = wanted.join(' ')
  useEffect(() => {
    if (!list) return
    let cancelled = false
    const develop = async () => {
      photos ??= await import('./board3d/boardPhotos')
      if (!cancelled) {
        await photos.photographBoards(list.split(' ') as Photographed[], refresh, () => cancelled)
      }
    }
    // Sans 3D, les cibles gardent leur nom.
    void develop().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [list])
  return (board) => photos?.boardPhotoOf(board)
}
