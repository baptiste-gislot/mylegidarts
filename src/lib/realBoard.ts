import { SECTOR_STEP } from './boardGeometry'
import { BOARD_SECTORS } from './heatmap'
import type { Dart, Mult } from './scoring'

/**
 * Rayons de la cible de saisie, en millimètres depuis le centre. L'encombrement
 * est celui d'une cible de compétition, mais le centre, les triples et les
 * doubles sont élargis (8 mm en vrai pour ces deux anneaux) : on les vise à la
 * souris, sans loupe.
 */
export const BOARD_MM = {
  bullseye: 11,
  bull: 26,
  tripleIn: 88,
  tripleOut: 112,
  doubleIn: 146,
  doubleOut: 170,
  /** Bord de la cible, couronne des numéros comprise. */
  edge: 225.5,
} as const

/** Durée du vol d'une fléchette sur la cible 3D, du clic à l'impact. */
export const FLIGHT_MS = 200

/** Une fléchette dont on connaît le point d'impact. */
export interface Impact extends Dart {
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

/**
 * Où dessiner une fléchette sur la cible. À défaut d'impact saisi (ou si un
 * pouvoir a changé son segment depuis), elle se plante au milieu du segment.
 * Null pour un raté au mur : il n'y a rien à dessiner.
 */
export function impactOf(dart: Dart): Impact | null {
  const { sector, mult, x, y } = dart
  if (x !== undefined && y !== undefined) {
    const touched = dartAt(x, y)
    if (touched?.sector === sector && touched.mult === mult) return { sector, mult, x, y }
  }
  if (sector === 0) return null
  if (sector === 25) {
    return { sector, mult, x: 0, y: mult === 2 ? 0 : (BOARD_MM.bullseye + BOARD_MM.bull) / 2 }
  }
  const radius =
    mult === 3
      ? (BOARD_MM.tripleIn + BOARD_MM.tripleOut) / 2
      : mult === 2
        ? (BOARD_MM.doubleIn + BOARD_MM.doubleOut) / 2
        : (BOARD_MM.tripleOut + BOARD_MM.doubleIn) / 2
  const angle = (BOARD_SECTORS as readonly number[]).indexOf(sector) * SECTOR_STEP
  return { sector, mult, x: radius * Math.sin(angle), y: radius * Math.cos(angle) }
}
