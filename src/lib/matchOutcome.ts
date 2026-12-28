// L'issue d'une partie enregistrée : la seule réponse à « qui a gagné ? ».
//
// Au défi, le plus gros total gagne ; ailleurs, c'est le drapeau won, posé par
// les règles du jeu. Plusieurs en tête, c'est une égalité, donc la victoire de
// personne — sauf en flétanque, où une équipe entière gagne ensemble. La vue
// duel_stats (supabase/schema.sql) applique la même règle aux duels.

import type { Side } from './fletanque'
import { gameLabel, isTurnGame, TURN_GAMES } from './gameCatalog'
import type { GameMode, SessionStatRow } from './useLeague'

/** Ce qu'il faut savoir d'une session pour la départager des autres. */
export interface Scored {
  mode: GameMode
  total: number
  won: boolean | null
}

/** Ceux qui ont le plus gros total : plusieurs en cas d'égalité. */
export function topScorers<T extends { total: number }>(lines: T[]): T[] {
  const best = Math.max(...lines.map((line) => line.total))
  return lines.filter((line) => line.total === best)
}

export interface Outcome<T> {
  /** En tête à la fin. Vide si la partie est abandonnée ou jouée seul au défi. */
  leaders: T[]
  /** Plusieurs joueurs en tête : personne n'a gagné. */
  tie: boolean
}

/** L'issue d'une partie, à partir de toutes ses sessions. */
export function outcomeOf<T extends Scored>(sessions: T[]): Outcome<T> {
  const mode = sessions[0]?.mode
  if (mode === 'volees') {
    // Seul au défi, on ne bat personne.
    const leaders = sessions.length > 1 ? topScorers(sessions) : []
    return { leaders, tie: leaders.length > 1 }
  }
  const leaders = sessions.filter((s) => s.won)
  return { leaders, tie: leaders.length > 1 && mode !== 'fletanque' }
}

/** Ce que la partie donne à `mine` : 1 victoire, 0 nul ou abandon, -1 défaite. */
export function resultFor<T extends Scored>(mine: T, sessions: T[]): 1 | 0 | -1 {
  const { leaders, tie } = outcomeOf(sessions)
  if (leaders.length === 0) return 0
  if (!leaders.includes(mine)) return -1
  return tie ? 0 : 1
}

type SheetSession = Pick<SessionStatRow, 'mode' | 'total' | 'won' | 'fletanque'>

/** Un camp de la feuille de partie : un joueur, ou une équipe en flétanque. */
export interface SheetSide<T> {
  team: Side | null
  sessions: T[]
  /** Le score tel qu'on l'affiche, dans l'unité du jeu. */
  score: string
  won: boolean
}

export interface MatchSheet<T> {
  game: string
  /** Ceux qui sont en tête d'abord, puis du plus gros total au plus petit. */
  sides: SheetSide<T>[]
  /** Les camps à égalité ; vide s'il y a un vainqueur, ou personne. */
  tied: SheetSide<T>[]
}

function scoreLabel({ mode, total, won }: Scored): string {
  if (isTurnGame(mode)) return TURN_GAMES[mode].totalLabel(total)
  return mode === '301' && !won ? `reste ${301 - total}` : `${total}`
}

/** La feuille d'une partie enregistrée, telle que l'historique et son détail l'affichent. */
export function matchSheet<T extends SheetSession>(sessions: T[]): MatchSheet<T> {
  const { leaders, tie } = outcomeOf(sessions)
  const isTeamGame = sessions[0]?.fletanque != null
  const groups = isTeamGame
    ? ([0, 1] as Side[]).map((team) => ({
        team,
        sessions: sessions.filter((s) => s.fletanque?.team === team),
      }))
    : sessions.map((session) => ({ team: null, sessions: [session] }))

  const sides = groups
    .filter((group) => group.sessions.length > 0)
    .map((group) => {
      const [first] = group.sessions
      return { ...group, first, leading: leaders.includes(first) }
    })
    .sort((a, b) => Number(b.leading) - Number(a.leading) || b.first.total - a.first.total)
    .map(({ team, sessions, first, leading }) => ({
      team,
      sessions,
      score: scoreLabel(first),
      won: leading && !tie,
    }))
  return {
    game: gameLabel(sessions[0]?.mode ?? 'volees'),
    sides,
    tied: tie ? sides.slice(0, leaders.length) : [],
  }
}

const listFormat = new Intl.ListFormat('fr-FR')

/** Le titre d'une partie ; `name` nomme un joueur à partir de sa session. */
export function matchTitle<T extends SheetSession>(
  { game, sides, tied }: MatchSheet<T>,
  name: (session: T) => string,
): string {
  const names = (side: SheetSide<T>) => side.sessions.map(name).join(' & ')
  const isChallenge = sides[0]?.sessions[0].mode === 'volees'
  const winner = sides.find((side) => side.won)
  const ending = winner
    ? `Victoire de ${names(winner)}`
    : tied.length > 0
      ? `Égalité entre ${listFormat.format(tied.map(names))}`
      : isChallenge
        ? `Partie solo de ${names(sides[0])}`
        : 'Partie abandonnée'
  return isChallenge ? ending : `${game} — ${ending}`
}
