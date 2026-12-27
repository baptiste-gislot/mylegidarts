import { SECTOR_STEP } from './boardGeometry'
import { BOARD_SECTORS } from './heatmap'
import type { Dart, Mult } from './scoring'

/** Rayons d'une cible de compétition, en millimètres depuis le centre. */
export const BOARD_MM = {
  bullseye: 6.35,
  bull: 15.9,
  tripleIn: 99,
  tripleOut: 107,
  doubleIn: 162,
  doubleOut: 170,
  /** Bord de la cible, couronne des numéros comprise. */
  edge: 225.5,
} as const

/** Un impact : le segment touché et sa position, en millimètres depuis le centre (y vers le haut). */
export interface Impact {
  dart: Dart
  x: number
  y: number
}

/**
 * Le segment sous un point de la cible. La couronne des numéros est un raté ;
 * hors de la cible, il n'y a rien à toucher (null).
 */
export function dartAt(x: number, y: number): Dart | null {
  const r = Math.hypot(x, y)
  if (r > BOARD_MM.edge) return null
  if (r <= BOARD_MM.bullseye) return { sector: 25, mult: 2 }
  if (r <= BOARD_MM.bull) return { sector: 25, mult: 1 }
  if (r > BOARD_MM.doubleOut) return { sector: 0, mult: 1 }

  const turn = BOARD_SECTORS.length
  const index = (Math.round(Math.atan2(x, y) / SECTOR_STEP) + turn) % turn
  let mult: Mult = 1
  if (r > BOARD_MM.tripleIn && r <= BOARD_MM.tripleOut) mult = 3
  else if (r > BOARD_MM.doubleIn) mult = 2
  return { sector: BOARD_SECTORS[index], mult }
}
