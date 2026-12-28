// Les trophées qu'une partie vient de débloquer : la carrière du joueur avec
// cette partie, comparée à la même sans elle.

import { type Badge, computeBadges } from './badges'
import type { PlayedGame, PlayedTournament } from './career'
import { resultFor } from './matchOutcome'
import { METALS, metalOf } from './medals'
import type { DuelStatRow } from './useLeague'

export interface PlayedMatch {
  id: string
  /** La rencontre de tournoi que cette partie a jouée. */
  tournament: { id: string; slot: string } | null
}

export interface PlayerRecord {
  playerId: string
  /** Toutes les sessions de ses parties, tous jeux, adversaires compris. */
  games: PlayedGame[]
  duels: DuelStatRow[]
  tournaments: PlayedTournament[]
}

export interface Unlock {
  playerId: string
  badge: Badge
}

/** Le bilan des face-à-face d'avant la partie : la vue duel_stats la compte déjà. */
function duelsBefore({ playerId, games, duels }: PlayerRecord, matchId: string): DuelStatRow[] {
  const sessions = games.filter((game) => game.match_id === matchId)
  const mine = sessions.find((game) => game.player_id === playerId)
  const opponent = sessions.find((game) => game.player_id !== playerId)
  if (!mine || !opponent || sessions.length !== 2) return duels
  const result = resultFor(mine, sessions)
  return duels
    .map((duel) =>
      duel.opponent_id === opponent.player_id
        ? {
            ...duel,
            played: duel.played - 1,
            wins: duel.wins - (result === 1 ? 1 : 0),
            losses: duel.losses - (result === -1 ? 1 : 0),
          }
        : duel,
    )
    .filter((duel) => duel.played > 0)
}

function badgesOf({ playerId, games, duels, tournaments }: PlayerRecord): Badge[] {
  const challenges = games
    .filter((g) => g.player_id === playerId && g.mode === 'volees' && g.powers === null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return computeBadges(challenges, duels, { playerId, games, tournaments })
}

/** Les trophées du joueur que cette partie a débloqués. */
export function unlockedBy(match: PlayedMatch, record: PlayerRecord): Badge[] {
  const before = badgesOf({
    ...record,
    games: record.games.filter((game) => game.match_id !== match.id),
    duels: duelsBefore(record, match.id),
    tournaments: record.tournaments.map(({ def, sessions }) => ({
      def,
      sessions: sessions.filter(
        (s) => def.id !== match.tournament?.id || s.tournament_slot !== match.tournament.slot,
      ),
    })),
  })
  const had = new Set(before.filter((badge) => badge.earned).map((badge) => badge.id))
  return badgesOf(record).filter((badge) => badge.earned && !had.has(badge.id))
}

/** Au-delà, la cérémonie lasserait : le reste attend dans la vitrine, et le message de fin le dit. */
export const MAX_SHOWN = 6

/**
 * L'ordre du spectacle : joueur par joueur, du plus courant au plus rare. S'il
 * y en a trop, chacun garde d'abord ses plus rares, à tour de rôle.
 */
export function lineUp(unlocks: Unlock[], max = MAX_SHOWN): Unlock[] {
  const rank = ({ badge }: Unlock) => METALS[metalOf(badge)].rank
  const players = [...new Set(unlocks.map((unlock) => unlock.playerId))]
  const ladders = players.map((id) =>
    unlocks.filter((unlock) => unlock.playerId === id).sort((a, b) => rank(b) - rank(a)),
  )
  const shown = new Set<Unlock>()
  for (let step = 0; shown.size < Math.min(max, unlocks.length); step++) {
    for (const ladder of ladders) {
      if (ladder[step] && shown.size < max) shown.add(ladder[step])
    }
  }
  return ladders.flatMap((ladder) => ladder.filter((unlock) => shown.has(unlock)).reverse())
}
