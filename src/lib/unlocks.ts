// Les trophées qu'une partie vient de débloquer : la carrière du joueur avec
// cette partie, comparée à la même sans elle.

import { type Badge, computeBadges } from './badges'
import type { PlayedGame, PlayedTournament } from './career'
import { METALS, metalOf } from './medals'

export interface PlayedMatch {
  id: string
  /** La rencontre de tournoi que cette partie a jouée. */
  tournament: { id: string; slot: string } | null
}

export interface PlayerRecord {
  playerId: string
  /** Toutes les sessions de ses parties, tous jeux, adversaires compris. */
  games: PlayedGame[]
  tournaments: PlayedTournament[]
}

export interface Unlock {
  playerId: string
  badge: Badge
}

/** Tous les trophées du joueur, à partir de sa carrière. */
export function badgesOf({ playerId, games, tournaments }: PlayerRecord): Badge[] {
  const challenges = games
    .filter((g) => g.player_id === playerId && g.mode === 'volees' && g.powers === null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return computeBadges(challenges, { playerId, games, tournaments })
}

/** La carrière du joueur sans cette partie. */
export function withoutMatch(match: PlayedMatch, record: PlayerRecord): PlayerRecord {
  return {
    ...record,
    games: record.games.filter((game) => game.match_id !== match.id),
    tournaments: record.tournaments.map(({ def, sessions }) => ({
      def,
      sessions: sessions.filter(
        (s) => def.id !== match.tournament?.id || s.tournament_slot !== match.tournament.slot,
      ),
    })),
  }
}

/** La carrière du joueur avec cette partie, comptée une seule fois même si elle y est déjà. */
export function withMatch(
  match: PlayedMatch,
  record: PlayerRecord,
  sessions: PlayedGame[],
): PlayerRecord {
  const before = withoutMatch(match, record)
  return {
    ...before,
    games: [...before.games, ...sessions],
    tournaments: before.tournaments.map(({ def, sessions: played }) => ({
      def,
      sessions:
        def.id === match.tournament?.id
          ? [
              ...played,
              ...sessions.map(({ player_id, total, won, created_at }) => ({
                player_id,
                total,
                won,
                created_at,
                tournament_slot: match.tournament!.slot,
              })),
            ]
          : played,
    })),
  }
}

/** Les trophées du joueur que cette partie a débloqués. */
export function unlockedBy(match: PlayedMatch, record: PlayerRecord): Badge[] {
  const before = badgesOf(withoutMatch(match, record))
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
