import { playedTournaments } from './career'
import { type PlayedMatch, type Unlock, unlockedBy } from './unlocks'
import { loadDuels, loadPlayerGames } from './useSessions'
import { loadTournamentSessions, loadTournaments } from './useTournaments'

/** Relit la carrière des joueurs après une partie enregistrée : ce qu'elle leur a débloqué. */
export async function findUnlocks(match: PlayedMatch, playerIds: string[]): Promise<Unlock[]> {
  // Hors tournoi, la partie ne peut rien y changer : inutile de les relire.
  const tournaments = match.tournament
    ? playedTournaments(...(await Promise.all([loadTournaments(), loadTournamentSessions()])))
    : []
  const unlocks = await Promise.all(
    playerIds.map(async (playerId) => {
      const [games, duels] = await Promise.all([loadPlayerGames(playerId), loadDuels(playerId)])
      return unlockedBy(match, { playerId, games, duels, tournaments }).map((badge) => ({
        playerId,
        badge,
      }))
    }),
  )
  return unlocks.flat()
}
