'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadCareers } from './careers'
import { type MatchInProgress, toEntries } from './match/inProgress'
import { type PlayedMatch, type PlayerRecord, withMatch } from './unlocks'

/** Chaque carrière, la partie qui vient de finir comprise. */
function including(match: MatchInProgress, careers: PlayerRecord[]): PlayerRecord[] {
  const { id, tournament } = match
  const played: PlayedMatch = {
    id,
    tournament: tournament && { id: tournament.id, slot: tournament.slot },
  }
  const created_at = new Date().toISOString()
  const sessions = toEntries(match).map(({ playerId, darts, total, won, powers }) => ({
    player_id: playerId,
    match_id: id,
    darts,
    total,
    mode: match.game,
    won: won ?? null,
    powers: powers ?? null,
    created_at,
  }))
  return careers.map((career) => withMatch(played, career, sessions))
}

/**
 * Les carrières des joueurs d'une partie finie, lues une seule fois : pour dire
 * ce qui leur manque de peu, puis ce que la partie a débloqué. Null tant
 * qu'elles ne sont pas arrivées.
 */
export function useMatchCareers(match: MatchInProgress | null, finished: boolean) {
  const [loaded, setLoaded] = useState<{ id: string; careers: PlayerRecord[] } | null>(null)
  const pending = useRef<{ id: string; careers: Promise<PlayerRecord[]> } | null>(null)

  const read = useCallback((id: string, players: string[]) => {
    if (pending.current?.id !== id) {
      const careers = loadCareers(players)
      pending.current = { id, careers }
      // Un échec ne compte pas : la prochaine demande réessaiera.
      careers.catch(() => {
        if (pending.current?.id === id) pending.current = null
      })
    }
    return pending.current.careers
  }, [])

  const id = finished ? match?.id : undefined
  const players = match?.order.join(' ')
  useEffect(() => {
    if (!id || !players) return
    let cancelled = false
    read(id, players.split(' '))
      .then((careers) => {
        if (!cancelled) setLoaded({ id, careers })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [id, players, read])

  const careers = useMemo(
    () => (match && finished && loaded?.id === match.id ? including(match, loaded.careers) : null),
    [match, finished, loaded],
  )
  /** Les mêmes, attendues s'il le faut. */
  const wait = async (played: MatchInProgress) =>
    including(played, await read(played.id, played.order))
  return { careers, wait }
}
