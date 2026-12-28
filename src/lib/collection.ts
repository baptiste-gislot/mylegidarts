// La collection d'un joueur : son pourcentage, ses étagères finies, et les
// trophées dont il est le plus proche.

import { type Badge, FAMILIES, type Family, isShelfDone, shelfOf } from './badges'

/** Les paliers de la collection, en pour cent. */
export const MILESTONES = [25, 50, 75, 100] as const

export interface Collection {
  badges: Badge[]
  /** Trophées gagnés et à gagner pour le 100 %, bonus mis à part. */
  earned: number
  total: number
  /** Trophées bonus gagnés. */
  bonus: number
  /** Jusqu'à 100, puis un point de plus par bonus. */
  percent: number
  /** Les étagères finies. */
  shelves: Family[]
}

export function collectionOf(badges: Badge[]): Collection {
  const core = badges.filter((badge) => !badge.bonus)
  const earned = core.filter((badge) => badge.earned).length
  const bonus = badges.filter((badge) => badge.bonus && badge.earned).length
  const complete = core.length > 0 && earned === core.length
  return {
    badges,
    earned,
    total: core.length,
    bonus,
    // Arrondi vers le bas : 100 % ne s'affiche qu'une fois tout gagné.
    percent: complete ? 100 + bonus : Math.floor((100 * earned) / Math.max(1, core.length)),
    shelves: FAMILIES.map(({ id }) => id).filter(
      (id) => shelfOf(badges, id).length > 0 && isShelfDone(badges, id),
    ),
  }
}

/** Le pourcentage tel qu'on l'écrit : « 71 % ». */
export const percentLabel = (percent: number) => `${percent} %`

/**
 * À quel point un trophée est à portée. Un cumul avance à chaque partie ; un
 * exploit aux neuf dixièmes reste loin, d'où la pente plus raide.
 */
const reach = ({ now, target, adds }: NonNullable<Badge['progress']>) =>
  adds ? now / target : (now / target) ** 3

/** Les trophées à gagner les plus proches, du plus au moins avancé. */
export function closest(badges: Badge[], count: number): Badge[] {
  return badges
    .filter((badge) => !badge.bonus && badge.progress && badge.progress.now > 0)
    .sort((a, b) => reach(b.progress!) - reach(a.progress!))
    .slice(0, count)
}
