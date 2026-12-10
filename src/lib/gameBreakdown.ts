// Le bilan d'un joueur jeu par jeu, pour son profil.
//
// Une session = une partie. Victoires, nuls et défaites ne se comptent que
// sur les parties à plusieurs : au défi, le plus gros total gagne (ex æquo
// en tête = nul) ; ailleurs, c'est le drapeau won (vainqueurs multiples = nul).
// Le défi à pouvoirs est un jeu à part : ses bonus faussent la comparaison.

import { gameLabel } from './gameCatalog'
import type { SessionStatRow } from './useLeague'

export type BreakdownSession = Pick<
  SessionStatRow,
  'player_id' | 'match_id' | 'total' | 'mode' | 'won' | 'powers'
>

export interface GameLine {
  /** Clé stable : le mode, ou 'pouvoirs' pour le défi à pouvoirs. */
  key: string
  label: string
  played: number
  /** Parties jouées à au moins deux, les seules où l'on gagne ou perd. */
  contested: number
  wins: number
  draws: number
  losses: number
}

function gameKey(session: BreakdownSession): string {
  return session.mode === 'volees' && session.powers !== null ? 'pouvoirs' : session.mode
}

function keyLabel(key: string): string {
  return key === 'pouvoirs' ? 'Défi à pouvoirs' : gameLabel(key)
}

/** Issue d'une partie pour `mine` : 1 victoire, 0 nul, -1 défaite. */
function outcome(mine: BreakdownSession, all: BreakdownSession[]): 1 | 0 | -1 {
  if (mine.mode === 'volees') {
    const best = Math.max(...all.map((s) => s.total))
    if (mine.total < best) return -1
    return all.filter((s) => s.total === best).length > 1 ? 0 : 1
  }
  const winners = all.filter((s) => s.won).length
  if (!mine.won) return winners > 0 ? -1 : 0
  return winners > 1 ? 0 : 1
}

/**
 * Bilan de `playerId` par jeu, le plus joué d'abord. `rows` doit contenir
 * toutes les sessions des parties du joueur, adversaires compris.
 */
export function gameBreakdown(rows: BreakdownSession[], playerId: string): GameLine[] {
  const byMatch = new Map<string, BreakdownSession[]>()
  for (const row of rows) {
    if (row.match_id === null) continue
    const list = byMatch.get(row.match_id) ?? []
    list.push(row)
    byMatch.set(row.match_id, list)
  }

  const lines = new Map<string, GameLine>()
  for (const mine of rows) {
    if (mine.player_id !== playerId) continue
    const key = gameKey(mine)
    const line = lines.get(key) ?? {
      key,
      label: keyLabel(key),
      played: 0,
      contested: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    }
    line.played += 1
    const all = mine.match_id === null ? [mine] : (byMatch.get(mine.match_id) ?? [mine])
    if (all.length >= 2) {
      line.contested += 1
      const result = outcome(mine, all)
      if (result === 1) line.wins += 1
      else if (result === -1) line.losses += 1
      else line.draws += 1
    }
    lines.set(key, line)
  }

  return [...lines.values()].sort(
    (a, b) => b.played - a.played || a.label.localeCompare(b.label, 'fr'),
  )
}
