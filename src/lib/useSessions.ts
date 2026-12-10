'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchAll } from './fetchAll'
import type { BreakdownSession } from './gameBreakdown'
import type { DuelSession } from './headToHead'
import { supabase } from './supabaseClient'
import type { DuelStatRow, SessionRow, SessionStatRow } from './useLeague'

/** Taille de page de l'historique, en sessions (une partie = 1 à N sessions). */
export const HISTORY_PAGE_SIZE = 60

/**
 * Historique paginé, sans le détail des fléchettes (vue session_stats).
 * « Voir plus » élargit la fenêtre depuis le début pour ne jamais couper
 * une partie en deux entre deux pages.
 */
export function useSessionHistory() {
  const [rows, setRows] = useState<SessionStatRow[] | null>(null)
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (count: number) => {
    if (!supabase) return
    // On demande une ligne de plus que la page pour savoir s'il en reste.
    const { data, error: err } = await supabase
      .from('session_stats')
      .select('*')
      .order('created_at', { ascending: false })
      .range(0, count)
    if (err) {
      setError(err.message)
      return
    }
    const list = data as SessionStatRow[]
    setHasMore(list.length > count)
    setRows(list.slice(0, count))
    setError(null)
  }, [])

  useEffect(() => {
    void load(limit)
    if (!supabase) return
    const channel = supabase
      .channel('history-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions' },
        () => void load(limit),
      )
      .subscribe()
    return () => {
      void supabase?.removeChannel(channel)
    }
  }, [limit, load])

  return {
    rows,
    hasMore,
    error,
    loadMore: () => setLimit((l) => l + HISTORY_PAGE_SIZE),
    reload: () => void load(limit),
  }
}

/**
 * Sessions complètes (avec fléchettes) d'un joueur, pour la page profil.
 * Défi 4 volées sans pouvoirs uniquement, comme le classement : les bonus
 * des pouvoirs fausseraient record et moyenne, et le 301 n'a rien à y faire.
 */
export function usePlayerSessions(playerId: string | undefined) {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase || !playerId) return
    let cancelled = false
    void supabase
      .from('sessions')
      .select('*')
      .eq('player_id', playerId)
      .eq('mode', 'volees')
      .is('powers', null)
      .order('created_at', { ascending: true })
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) setError(err.message)
        else setSessions(data as SessionRow[])
      })
    return () => {
      cancelled = true
    }
  }, [playerId])

  return { sessions, error }
}

/** Numérote les canaux : la page des records et l'écran d'attente écoutent en même temps. */
let statsChannelCount = 0

/**
 * Toutes les sessions de défi sans pouvoirs de la ligue, sans le détail des
 * fléchettes (vue session_stats), pour les records et l'écran d'attente.
 * Rechargées à chaque partie enregistrée ou supprimée.
 */
export function useAllSessionStats() {
  const [rows, setRows] = useState<SessionStatRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let cancelled = false
    // Chaque chargement porte un numéro : seul le dernier lancé a le droit
    // d'écrire, pour qu'une réponse lente ne remplace pas une plus fraîche.
    let latest = 0
    const load = () => {
      const ticket = ++latest
      void fetchAll<SessionStatRow>((from, to) =>
        client
          .from('session_stats')
          .select('*')
          .eq('mode', 'volees')
          .is('powers', null)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      ).then(({ data, error: err }) => {
        if (cancelled || ticket !== latest) return
        if (err) setError(err)
        else {
          setRows(data)
          setError(null)
        }
      })
    }
    load()
    // Le kiosque reste ouvert toute la journée : les records suivent les parties.
    const channel = client
      .channel(`session-stats-changes-${++statsChannelCount}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, load)
      .subscribe()
    return () => {
      cancelled = true
      void client.removeChannel(channel)
    }
  }, [])

  return { rows, error }
}

/** Bilan des face-à-face d'un joueur (parties à 2, tous modes confondus). */
export function useDuels(playerId: string | undefined) {
  const [duels, setDuels] = useState<DuelStatRow[] | null>(null)

  useEffect(() => {
    if (!supabase || !playerId) return
    let cancelled = false
    void supabase
      .from('duel_stats')
      .select('*')
      .eq('player_id', playerId)
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (!err) setDuels(data as DuelStatRow[])
      })
    return () => {
      cancelled = true
    }
  }, [playerId])

  return duels
}

/** Les parties en commun de deux joueurs, pour le face-à-face jeu par jeu. */
export function useHeadToHeadRows(a: string | undefined, b: string | undefined) {
  const [rows, setRows] = useState<DuelSession[] | null>(null)

  useEffect(() => {
    if (!supabase || !a || !b) return
    let cancelled = false
    void supabase
      .from('session_stats')
      .select('player_id, match_id, total, mode, won')
      .in('player_id', [a, b])
      .not('match_id', 'is', null)
      .then(({ data, error: err }) => {
        if (cancelled) return
        setRows(err ? [] : (data as DuelSession[]))
      })
    return () => {
      cancelled = true
    }
  }, [a, b])

  return rows
}

/** Sessions complètes d'une partie (match_id partagé, ou session seule). */
export function useMatchSessions(matchId: string | undefined) {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase || !matchId) return
    let cancelled = false
    void supabase
      .from('sessions')
      .select('*')
      .or(`match_id.eq.${matchId},id.eq.${matchId}`)
      .order('total', { ascending: false })
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) setError(err.message)
        else setSessions(data as SessionRow[])
      })
    return () => {
      cancelled = true
    }
  }, [matchId])

  return { sessions, error }
}

/** Colonnes utiles au bilan par jeu. */
const BREAKDOWN_COLUMNS = 'player_id, match_id, total, mode, won, powers'
/** Identifiants de parties par requête : la liste passe dans l'URL. */
const MATCH_CHUNK = 100

/**
 * Toutes les parties d'un joueur, tous jeux confondus, avec les sessions de
 * ses adversaires : de quoi faire son bilan jeu par jeu.
 */
export function usePlayerGames(playerId: string | undefined) {
  const [rows, setRows] = useState<BreakdownSession[] | null>(null)

  useEffect(() => {
    if (!supabase || !playerId) return
    const client = supabase
    let cancelled = false
    void (async () => {
      const own = await fetchAll<BreakdownSession>((from, to) =>
        client
          .from('session_stats')
          .select(BREAKDOWN_COLUMNS)
          .eq('player_id', playerId)
          .order('id')
          .range(from, to),
      )
      if (own.error) {
        if (!cancelled) setRows([])
        return
      }
      const matchIds = [
        ...new Set(own.data.map((s) => s.match_id).filter((id): id is string => id !== null)),
      ]
      const opponents: BreakdownSession[] = []
      for (let i = 0; i < matchIds.length; i += MATCH_CHUNK) {
        const { data, error } = await client
          .from('session_stats')
          .select(BREAKDOWN_COLUMNS)
          .in('match_id', matchIds.slice(i, i + MATCH_CHUNK))
          .neq('player_id', playerId)
        if (error) break
        opponents.push(...(data as BreakdownSession[]))
      }
      if (!cancelled) setRows([...own.data, ...opponents])
    })()
    return () => {
      cancelled = true
    }
  }, [playerId])

  return rows
}
