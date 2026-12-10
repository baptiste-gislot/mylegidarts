// La rétrospective de l'année, pour l'écran d'attente : de quoi raconter la
// saison en quelques chiffres. Calculée sur le défi 4 volées sans pouvoirs,
// comme le classement et les records.

import { MIN_RANKED_GAMES } from './ranking'
import type { SessionStatRow } from './useLeague'

export type RecapSession = Pick<SessionStatRow, 'player_id' | 'total' | 'count_180' | 'created_at'>

export interface Holders {
  /** Plusieurs détenteurs en cas d'ex æquo. */
  ids: string[]
  value: number
}

export interface YearRecap {
  year: number
  games: number
  players: number
  count180: number
  /** Meilleur score de partie de l'année. */
  best: Holders
  /** Joueur le plus assidu : le plus de parties dans l'année. */
  mostGames: Holders
  /** Meilleure moyenne, parmi ceux qui ont joué au moins MIN_RANKED_GAMES parties. */
  bestAverage: Holders | null
}

const parisYear = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' })
const parisMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', month: 'numeric' })

/**
 * L'année à raconter à cette date : en décembre, celle qui s'achève ; en
 * janvier, celle qui vient de finir. Null le reste de l'année.
 */
export function recapYear(date: Date): number | null {
  const year = Number(parisYear.format(date))
  const month = Number(parisMonth.format(date))
  if (month === 12) return year
  if (month === 1) return year - 1
  return null
}

function top(entries: [string, number][]): Holders {
  const value = Math.max(...entries.map(([, v]) => v))
  return { ids: entries.filter(([, v]) => v === value).map(([id]) => id), value }
}

/** La rétrospective de `year`, ou null si personne n'a joué cette année-là. */
export function yearRecap(rows: RecapSession[], year: number): YearRecap | null {
  const own = rows.filter((r) => Number(parisYear.format(new Date(r.created_at))) === year)
  if (own.length === 0) return null

  const byPlayer = new Map<string, { games: number; sum: number; best: number }>()
  for (const row of own) {
    const entry = byPlayer.get(row.player_id) ?? { games: 0, sum: 0, best: 0 }
    entry.games += 1
    entry.sum += row.total
    entry.best = Math.max(entry.best, row.total)
    byPlayer.set(row.player_id, entry)
  }
  const players = [...byPlayer.entries()]
  const regulars = players.filter(([, p]) => p.games >= MIN_RANKED_GAMES)

  return {
    year,
    games: own.length,
    players: players.length,
    count180: own.reduce((sum, r) => sum + r.count_180, 0),
    best: top(players.map(([id, p]) => [id, p.best])),
    mostGames: top(players.map(([id, p]) => [id, p.games])),
    bestAverage:
      regulars.length > 0
        ? top(regulars.map(([id, p]) => [id, Math.round(p.sum / p.games)]))
        : null,
  }
}
