'use client'

import { useRef } from 'react'
import type { PlayedGame } from './career'
import { fetchAll, unwrap } from './fetchAll'
import type { DuelSession } from './headToHead'
import { supabase } from './supabaseClient'
import { useLiveQuery } from './sync/useLiveQuery'
import type { DuelStatRow, SessionRow, SessionStatRow } from './useLeague'

// Toutes ces lectures suivent les parties enregistrées ou supprimées, même
// depuis un autre appareil : le kiosque reste ouvert toute la journée.
const tables = ['sessions']

/** Taille de page de l'historique, en sessions (une partie = 1 à N sessions). */
export const HISTORY_PAGE_SIZE = 60

/**
 * Historique paginé, sans le détail des fléchettes (vue session_stats).
 * « Voir plus » élargit la fenêtre depuis le début pour ne jamais couper
 * une partie en deux entre deux pages.
 */
export function useSessionHistory() {
  const limit = useRef(HISTORY_PAGE_SIZE)
  const { data, error, reload } = useLiveQuery('historique', {
    tables,
    load: async () => {
      const count = limit.current
      // On demande une ligne de plus que la page pour savoir s'il en reste.
      const list = unwrap(
        await supabase!
          .from('session_stats')
          .select('*')
          .order('created_at', { ascending: false })
          .range(0, count),
      ) as SessionStatRow[]
      return { rows: list.slice(0, count), hasMore: list.length > count }
    },
  })

  return {
    rows: data?.rows ?? null,
    hasMore: data?.hasMore ?? false,
    error,
    loadMore: () => {
      limit.current += HISTORY_PAGE_SIZE
      void reload()
    },
  }
}

/**
 * Sessions complètes (avec fléchettes) d'un joueur, pour la page profil.
 * Défi 4 volées sans pouvoirs uniquement, comme le classement : les bonus
 * des pouvoirs fausseraient record et moyenne, et le 301 n'a rien à y faire.
 */
export function usePlayerSessions(playerId: string | undefined) {
  const { data: sessions, error } = useLiveQuery(playerId ?? null, {
    tables,
    load: async () =>
      unwrap(
        await supabase!
          .from('sessions')
          .select('*')
          .eq('player_id', playerId!)
          .eq('mode', 'volees')
          .is('powers', null)
          .order('created_at', { ascending: true }),
      ) as SessionRow[],
  })
  return { sessions, error }
}

/**
 * Toutes les sessions de défi sans pouvoirs de la ligue, sans le détail des
 * fléchettes (vue session_stats), pour les records et l'écran d'attente.
 */
export function useAllSessionStats() {
  const { data: rows, error } = useLiveQuery('records', {
    tables,
    load: async () =>
      unwrap(
        await fetchAll<SessionStatRow>((from, to) =>
          supabase!
            .from('session_stats')
            .select('*')
            .eq('mode', 'volees')
            .is('powers', null)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to),
        ),
      ),
  })
  return { rows, error }
}

/** Bilan des face-à-face d'un joueur (parties à 2, tous modes confondus). */
export const loadDuels = async (playerId: string) =>
  unwrap(await supabase!.from('duel_stats').select('*').eq('player_id', playerId)) as DuelStatRow[]

/** Le même bilan, tenu à jour en direct. */
export function useDuels(playerId: string | undefined) {
  return useLiveQuery(playerId ?? null, { tables, load: () => loadDuels(playerId!) }).data
}

/** Les parties en commun de deux joueurs, pour le face-à-face jeu par jeu. */
export function useHeadToHeadRows(a: string | undefined, b: string | undefined) {
  return useLiveQuery(a && b ? `${a}/${b}` : null, {
    tables,
    load: async () =>
      unwrap(
        await supabase!
          .from('session_stats')
          .select('player_id, match_id, total, mode, won')
          .in('player_id', [a, b])
          .not('match_id', 'is', null),
      ) as DuelSession[],
  }).data
}

/** Sessions complètes d'une partie (match_id partagé, ou session seule). */
export function useMatchSessions(matchId: string | undefined) {
  const { data: sessions, error } = useLiveQuery(matchId ?? null, {
    tables,
    load: async () =>
      unwrap(
        await supabase!
          .from('sessions')
          .select('*')
          .or(`match_id.eq.${matchId},id.eq.${matchId}`)
          .order('total', { ascending: false }),
      ) as SessionRow[],
  })
  return { sessions, error }
}

/** Colonnes utiles au bilan par jeu et aux trophées. */
const GAME_COLUMNS = 'player_id, match_id, total, mode, won, powers, darts, created_at'
/** Identifiants de parties par requête : la liste passe dans l'URL. */
const MATCH_CHUNK = 100

/**
 * Toutes les parties d'un joueur, tous jeux confondus, avec les sessions de
 * ses adversaires : de quoi faire son bilan jeu par jeu et ses trophées.
 */
export async function loadPlayerGames(playerId: string): Promise<PlayedGame[]> {
  const client = supabase!
  const own = unwrap(
    await fetchAll<PlayedGame>((from, to) =>
      client
        .from('sessions')
        .select(GAME_COLUMNS)
        .eq('player_id', playerId)
        .order('id')
        .range(from, to),
    ),
  )
  const matchIds = [
    ...new Set(own.map((s) => s.match_id).filter((id): id is string => id !== null)),
  ]
  const opponents: PlayedGame[] = []
  for (let i = 0; i < matchIds.length; i += MATCH_CHUNK) {
    opponents.push(
      ...(unwrap(
        await client
          .from('sessions')
          .select(GAME_COLUMNS)
          .in('match_id', matchIds.slice(i, i + MATCH_CHUNK))
          .neq('player_id', playerId),
      ) as PlayedGame[]),
    )
  }
  return [...own, ...opponents]
}

/** Les mêmes parties, tenues à jour en direct. */
export function usePlayerGames(playerId: string | undefined) {
  return useLiveQuery(playerId ?? null, { tables, load: () => loadPlayerGames(playerId!) }).data
}
