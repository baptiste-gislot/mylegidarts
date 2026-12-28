import type { DartSkin } from './dartSkins'
import { topScorers } from './matchOutcome'
import type { Gear } from './rewards'

/** Une ligne du récapitulatif de fin : un joueur, ou une équipe en flétanque. */
export interface RecapLine {
  playerId: string
  /** Rang dans l'ordre de passage (ou numéro d'équipe). */
  rank: number
  /** Ses fléchettes, qui donnent sa couleur au sacre. */
  skin: DartSkin
  /** Sa panoplie : sa cible et son sacre l'attendent s'il gagne. */
  gear: Gear
  name: string
  /** Les prénoms à l'affiche du sacre : un joueur, ou les deux d'une équipe. */
  people: string[]
  total: number
  /** Le score en toutes lettres, tel que le sacre l'affiche. */
  score: string
  won: boolean
  record: boolean
  sub: string | null
}

export interface Verdict {
  /** Plusieurs en cas d'égalité. */
  winners: RecapLine[]
  /** Dernier de la partie, ou les deux derniers à égalité ; vide s'il n'y a personne à chambrer. */
  last: RecapLine[]
}

/**
 * Qui sacrer et qui chambrer. Null s'il n'y a pas de vainqueur à proclamer :
 * un joueur seul au défi 4 volées ne bat personne.
 */
export function verdictOf(lines: RecapLine[]): Verdict | null {
  if (lines.length === 0) return null
  let winners = lines.filter((line) => line.won)
  if (winners.length === 0) {
    if (lines.length < 2) return null
    winners = topScorers(lines)
  }
  const others = lines.filter((line) => !winners.includes(line))
  const worst = Math.min(...others.map((line) => line.total))
  const last = others.filter((line) => line.total === worst)
  // Au-delà de deux ex æquo, ce n'est plus une dernière place.
  return { winners, last: last.length > 2 ? [] : last }
}
