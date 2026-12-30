// La carrière d'un joueur, relue depuis ses parties : les faits dont les règles
// de badges.ts tirent les trophées. Aucun seuil ici, seulement des mesures.

import { type BreakdownSession, gameKey } from './gameBreakdown'
import { resultFor } from './matchOutcome'
import { DARTS_PER_VOLLEY, type Dart, sessionTotal, VOLLEYS_PER_SESSION, volleys } from './scoring'
import {
  replayTournament,
  type TournamentDef,
  type TournamentSession,
  type TournamentView,
} from './tournament'

/** Une session de défi sans pouvoirs, vue par son seul joueur. */
export interface ChallengeSession {
  darts: Dart[]
  total: number
  created_at: string
}

/** Une session de n'importe quel jeu, avec ses fléchettes et sa date. */
export interface PlayedGame extends BreakdownSession {
  darts: Dart[]
  created_at: string
}

export interface PlayedTournament {
  def: TournamentDef
  sessions: TournamentSession[]
}

/** Chaque tournoi avec les parties qui s'y rattachent. */
export const playedTournaments = (
  defs: TournamentDef[],
  sessions: (TournamentSession & { tournament_id: string })[],
): PlayedTournament[] =>
  defs.map((def) => ({ def, sessions: sessions.filter((s) => s.tournament_id === def.id) }))

export interface CareerInput {
  /** Ses défis sans pouvoirs, du plus ancien au plus récent. */
  sessions: ChallengeSession[]
  playerId: string
  /** Toutes les sessions de ses parties, tous jeux, adversaires compris. */
  games: PlayedGame[]
  tournaments: PlayedTournament[]
}

export interface Challenge extends ChallengeSession {
  /** Ses volées complètes. */
  hands: Dart[][]
  /** Le total de chaque volée complète. */
  scores: number[]
}

/** Une partie jouée à plusieurs. */
export interface Contest {
  /** Le jeu, « pouvoirs » pour le défi à pouvoirs. */
  game: string
  mine: PlayedGame
  others: PlayedGame[]
  /** 1 victoire, 0 nul ou abandon, -1 défaite. */
  result: 1 | 0 | -1
  /** Écart avec le meilleur adversaire, négatif s'il est devant. */
  margin: number
}

/** Le bilan des duels contre un même joueur, comme la vue duel_stats. */
export interface Duel {
  wins: number
  losses: number
}

/** Jusqu'où il est allé dans un tournoi, du premier pas au titre. */
export const STAGES = ['engage', 'qualifie', 'finaliste', 'champion'] as const
export type Stage = (typeof STAGES)[number]

export interface Career {
  challenges: Challenge[]
  /** Toutes ses fléchettes et ses volées complètes au défi. */
  darts: Dart[]
  hands: Dart[][]
  scores: number[]
  /** Ses parties à plusieurs, dans l'ordre, tous jeux confondus. */
  contests: Contest[]
  /** Les mêmes, au défi sans pouvoirs seulement. */
  challengeContests: Contest[]
  /** Toutes ses parties, seul ou non, dans l'ordre. */
  games: PlayedGame[]
  /** Les jeux auxquels il a joué. */
  gameKinds: Set<string>
  /** Date et heure de chacune de ses parties, à Paris. */
  moments: Moment[]
  /** Son bilan contre chacun de ses adversaires, en duel. */
  duels: Duel[]
  /** Les étapes atteintes, tous tournois confondus. */
  stages: Set<Stage>
}

// ---------- Calendrier ----------

export interface Moment {
  /** « 2026-12-28 ». */
  day: string
  /** « 2026-12 ». */
  month: string
  /** Numéro de semaine continu, du lundi au dimanche. */
  week: number
  hour: number
}

const DAY_MS = 86_400_000
const parisTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
})

export function momentOf(date: string): Moment {
  const parts = Object.fromEntries(
    parisTime.formatToParts(new Date(date)).map(({ type, value }) => [type, value]),
  )
  const month = `${parts.year}-${parts.month}`
  const day = `${month}-${parts.day}`
  // Le 1er janvier 1970 était un jeudi : +3 fait commencer les semaines le lundi.
  const week = Math.floor((Date.parse(day) / DAY_MS + 3) / 7)
  return { day, month, week, hour: Number(parts.hour) }
}

// ---------- Mesures ----------

/** La plus longue suite d'éléments consécutifs qui remplissent la condition. */
export function longestRun<T>(items: T[], fits: (item: T) => boolean): number {
  let best = 0
  let run = 0
  for (const item of items) {
    run = fits(item) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Combien de fois revient la valeur la plus fréquente. */
export function mostRepeated(values: (string | number)[]): number {
  const counts = new Map<string | number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return Math.max(0, ...counts.values())
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Parties de recul avant de comparer un joueur à lui-même. */
export const HINDSIGHT = 10

/**
 * Chaque total comparé à ceux d'avant, une fois le recul pris : `gap` est
 * l'écart à la moyenne d'alors, `record` dit s'il a battu son record.
 */
export function selfComparison(totals: number[], after = HINDSIGHT) {
  return totals.slice(after).map((total, i) => {
    const before = totals.slice(0, after + i)
    return { gap: total - mean(before), record: total > Math.max(...before) }
  })
}

/** Le plus grand saut entre dix parties de suite et la moyenne de toutes celles d'avant. */
export function bestLeap(totals: number[]): number {
  let best = Number.NEGATIVE_INFINITY
  for (let end = 2 * HINDSIGHT; end <= totals.length; end++) {
    const start = end - HINDSIGHT
    best = Math.max(best, mean(totals.slice(start, end)) - mean(totals.slice(0, start)))
  }
  return best
}

/** Totaux cumulés d'un défi après chaque volée. */
const running = (game: PlayedGame): number[] => {
  let sum = 0
  return volleys(game.darts).map((volley) => {
    sum += sessionTotal(volley)
    return sum
  })
}

/** Retard sur le premier avant la dernière volée d'un défi ; négatif s'il mène. */
export function lateDeficit({ mine, others }: Contest): number {
  const before = (game: PlayedGame) => running(game)[VOLLEYS_PER_SESSION - 2] ?? 0
  return Math.max(...others.map(before)) - before(mine)
}

/** Seul en tête après chacune des volées. */
export function ledThroughout({ mine, others }: Contest): boolean {
  const theirs = others.map(running)
  return running(mine).every((sum, i) => theirs.every((run) => sum > (run[i] ?? 0)))
}

/** Mené après chaque volée, jusqu'à l'avant-dernière comprise. */
export function trailedUntilLast({ mine, others }: Contest): boolean {
  const own = running(mine)
  const theirs = others.map(running)
  return Array.from({ length: VOLLEYS_PER_SESSION - 1 }, (_, i) => i).every((i) =>
    theirs.some((run) => (run[i] ?? 0) > (own[i] ?? 0)),
  )
}

/** Le bilan contre chaque adversaire après chacun des duels, dans l'ordre où ils ont été joués. */
function* duelHistory(contests: Contest[]): Generator<Map<string, Duel>> {
  const record = new Map<string, Duel>()
  for (const { others, result } of contests) {
    if (others.length !== 1) continue
    const { wins, losses } = record.get(others[0].player_id) ?? { wins: 0, losses: 0 }
    record.set(others[0].player_id, {
      wins: wins + (result === 1 ? 1 : 0),
      losses: losses + (result === -1 ? 1 : 0),
    })
    yield record
  }
}

/** A-t-il mené tous ses face-à-face à un moment, contre au moins deux joueurs ? */
export function ledEveryDuel(contests: Contest[]): boolean {
  for (const record of duelHistory(contests)) {
    if (record.size >= 2 && [...record.values()].every(({ wins, losses }) => wins > losses))
      return true
  }
  return false
}

/** A-t-il gagné un duel après au moins `losses` défaites de suite contre le même joueur ? */
export function tookRevenge(contests: Contest[], losses: number): boolean {
  const streaks = new Map<string, number>()
  for (const { others, result } of contests) {
    if (others.length !== 1) continue
    const opponent = others[0].player_id
    const streak = streaks.get(opponent) ?? 0
    if (result === 1 && streak >= losses) return true
    streaks.set(opponent, result === -1 ? streak + 1 : 0)
  }
  return false
}

// ---------- Tournois ----------

function stagesIn(view: TournamentView, played: boolean, playerId: string): Stage[] {
  const stages: Stage[] = played ? ['engage'] : []
  const seatedIn = (round: TournamentView['bracket'][number] | undefined) =>
    round?.rencontres.some(({ a, b }) => a === playerId || b === playerId) ?? false
  if (seatedIn(view.bracket[0])) stages.push('qualifie')
  if (seatedIn(view.bracket.at(-1))) stages.push('finaliste')
  if (view.champion === playerId) stages.push('champion')
  return stages
}

// ---------- Assemblage ----------

function contestsOf(games: PlayedGame[], playerId: string): Contest[] {
  const byMatch = new Map<string, PlayedGame[]>()
  for (const game of games) {
    if (game.match_id === null) continue
    byMatch.set(game.match_id, [...(byMatch.get(game.match_id) ?? []), game])
  }
  return [...byMatch.values()].flatMap((sessions) => {
    const mine = sessions.find((s) => s.player_id === playerId)
    const others = sessions.filter((s) => s !== mine)
    if (!mine || others.length === 0) return []
    return {
      game: gameKey(mine),
      mine,
      others,
      result: resultFor(mine, sessions),
      margin: mine.total - Math.max(...others.map((s) => s.total)),
    }
  })
}

/** Relit une carrière ; avec `since`, seulement les parties jouées depuis cette date. */
export function careerOf(input: CareerInput, since?: string): Career {
  const from = since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(since)
  const recent = <T extends { created_at: string }>(rows: T[]) =>
    rows.filter((row) => Date.parse(row.created_at) >= from)

  const challenges = recent(input.sessions).map((session) => {
    const hands = volleys(session.darts).filter((hand) => hand.length === DARTS_PER_VOLLEY)
    return { ...session, hands, scores: hands.map(sessionTotal) }
  })
  const games = recent(input.games).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const own = games.filter((game) => game.player_id === input.playerId)
  const contests = contestsOf(games, input.playerId)
  const stages = input.tournaments.flatMap(({ def, sessions }) => {
    const rows = recent(sessions)
    const played = rows.some((row) => row.player_id === input.playerId)
    return stagesIn(replayTournament(def, rows), played, input.playerId)
  })

  return {
    challenges,
    darts: challenges.flatMap((c) => c.darts),
    hands: challenges.flatMap((c) => c.hands),
    scores: challenges.flatMap((c) => c.scores),
    contests,
    challengeContests: contests.filter((c) => c.game === 'volees'),
    games: own,
    gameKinds: new Set(own.map(gameKey)),
    moments: own.map((game) => momentOf(game.created_at)),
    duels: [...([...duelHistory(contests)].at(-1)?.values() ?? [])],
    stages: new Set(stages),
  }
}
