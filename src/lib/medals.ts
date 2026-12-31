// À quoi ressemble la médaille de chaque trophée : sa forme dit la famille, son
// métal dit combien de joueurs l'avaient déjà quand les seuils ont été fixés.

import { type Badge, FAMILIES, type Family } from './badges'

/** Du plus courant au plus rare ; la nuit est réservée aux secrets. */
export const METALS = {
  bronze: { label: 'Bronze', rank: 0 },
  argent: { label: 'Argent', rank: 1 },
  or: { label: 'Or', rank: 2 },
  nuit: { label: 'Secret', rank: 3 },
  platine: { label: 'Platine', rank: 4 },
} as const
export type Metal = keyof typeof METALS

/** Sur les 13 joueurs réguliers : 4 à 7 l'avaient pour l'argent, 1 à 3 pour l'or, personne pour le platine. */
export const RARER: Record<'argent' | 'or' | 'platine', string[]> = {
  argent: [
    'triples-game',
    'triples-100',
    'doubles-50',
    'home-of-20',
    'triple-each-volley',
    'three-triples',
    'bull-5',
    'total-300',
    'cruise',
    'carbon-copy',
    'no-waste',
    'swiss-clock',
    'new-level',
    'days-50',
    'weeks-10',
    'marathon-day',
    'wins-in-a-row',
    'comeback',
    'duels-10',
    'revenge',
    'nemesis',
    'fletanque-win',
    'games-4',
    'shanghai-win',
    'games-3-wins',
    'shanghai-100',
    'tournament-bracket',
    'tournament-final',
    'centre-50',
    'clean-5',
    'rise-5',
    'challenges-100',
    'lunch-10',
    'win-300',
    'win-double',
    'lost-100',
    'shaky-hand',
    'losses-day',
    'desert',
    'punching-ball',
  ],
  or: [
    'hidden-shanghai',
    'all-triples',
    'triples-250',
    'volley-140',
    'big',
    'clean-50',
    'full-week',
    'games-200',
    'untouchable',
    'wins-50',
    'fletanque-3-wins',
    'cricket-win',
    'killer-win',
    'tournament-win',
    'doubles-100',
    'wide-fan',
    'volleys-100',
    'double-100',
    'games-300',
    'shanghai-3-wins',
    'powers-win',
  ],
  platine: ['180', 'double-180'],
}

export function metalOf({ id, family }: Pick<Badge, 'id' | 'family'>): Metal {
  if (family === 'secrets') return 'nuit'
  if (RARER.platine.includes(id)) return 'platine'
  if (RARER.or.includes(id)) return 'or'
  return RARER.argent.includes(id) ? 'argent' : 'bronze'
}

export interface MedalLook {
  /** Deux médailles de même clé sont identiques. */
  key: string
  family: Family
  metal: Metal
  icon: string
  /** Gravés au dos. */
  label: string
  description: string
  shelf: string
  /** Frappée : métal et émail. Sinon, un flan de fer qui attend son joueur. */
  struck: boolean
}

/** La médaille à montrer ; un secret pas encore gagné ne laisse rien deviner. */
export function medalOf(badge: Badge): MedalLook {
  const hidden = badge.secret === true && !badge.earned
  return {
    key: hidden ? 'secret' : `${badge.id}:${badge.earned ? 'frappee' : 'flan'}`,
    family: badge.family,
    metal: metalOf(badge),
    icon: hidden ? '❔' : badge.icon,
    label: hidden ? '???' : badge.label,
    description: hidden ? 'Trophée secret' : badge.description,
    shelf: FAMILIES.find(({ id }) => id === badge.family)?.label ?? '',
    struck: badge.earned,
  }
}
