import { playedTournaments } from './career'
import type { PlayerRecord } from './unlocks'
import { loadPlayerGames } from './useSessions'
import { loadTournamentSessions, loadTournaments } from './useTournaments'

/** Lit la carrière de ces joueurs, dans l'ordre demandé. */
export async function loadCareers(playerIds: string[]): Promise<PlayerRecord[]> {
  const [defs, sessions, ...games] = await Promise.all([
    loadTournaments(),
    loadTournamentSessions(),
    ...playerIds.map(loadPlayerGames),
  ])
  const tournaments = playedTournaments(defs, sessions)
  return playerIds.map((playerId, i) => ({ playerId, games: games[i], tournaments }))
}
