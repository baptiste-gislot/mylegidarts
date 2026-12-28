'use client'

import { fetchAll, unwrap } from './fetchAll'
import { supabase } from './supabaseClient'
import { useLiveQuery } from './sync/useLiveQuery'
import type { Tiebreak, TournamentMode, TournamentSession } from './tournament'

export interface TournamentRow {
  id: string
  name: string
  mode: TournamentMode
  pools: string[][]
  forfeits: string[]
  tiebreaks: Record<string, Tiebreak>
  created_at: string
}

function codeError(message: string): string {
  return message.includes('code invalide') ? 'Code de suppression incorrect.' : message
}

/** Tous les tournois, le plus récent d'abord. */
export const loadTournaments = async () =>
  unwrap(
    await supabase!.from('tournaments').select('*').order('created_at', { ascending: false }),
  ) as TournamentRow[]

/** Les mêmes, tenus à jour en direct. */
export function useTournaments() {
  const {
    data: tournaments,
    error,
    reload,
  } = useLiveQuery('tournois', { tables: ['tournaments'], load: loadTournaments })

  async function createTournament(
    name: string,
    mode: TournamentMode,
    pools: string[][],
  ): Promise<{ id: string } | { error: string }> {
    if (!supabase) return { error: 'Supabase n’est pas configuré.' }
    const { data, error: err } = await supabase
      .from('tournaments')
      .insert({ name: name.trim(), mode, pools })
      .select('id')
      .single()
    if (err) return { error: err.message }
    await reload()
    return { id: (data as { id: string }).id }
  }

  async function updateTournament(
    id: string,
    patch: { forfeits?: string[]; tiebreaks?: Record<string, Tiebreak> },
  ): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.from('tournaments').update(patch).eq('id', id)
    if (err) return err.message
    await reload()
    return null
  }

  async function deleteTournament(id: string, code: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.rpc('delete_tournament', { tid: id, code })
    if (err) return codeError(err.message)
    await reload()
    return null
  }

  return { tournaments, error, createTournament, updateTournament, deleteTournament }
}

export type TournamentPart = TournamentSession & { tournament_id: string }

/** Les parties rattachées à un tournoi, tous tournois confondus. */
export const loadTournamentSessions = async () =>
  unwrap(
    await fetchAll<TournamentPart>((from, to) =>
      supabase!
        .from('sessions')
        .select('player_id, total, won, tournament_id, tournament_slot, created_at')
        .not('tournament_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
  )

/** Les mêmes, tenues à jour en direct. */
export function useTournamentSessions() {
  const { data: sessions, error } = useLiveQuery('parties-de-tournoi', {
    tables: ['sessions'],
    load: loadTournamentSessions,
  })
  return { sessions, error }
}
