'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { supabase } from '../supabaseClient'
import { createLiveQuery, EMPTY, type LiveQuery, type LiveQuerySpec } from './liveQuery'
import { supabaseFeed } from './supabaseFeed'

/** Sans base configurée, ou sans rien à demander : toujours vide. */
const IDLE: LiveQuery<never> = {
  getSnapshot: () => EMPTY,
  subscribe: () => () => {},
  reload: async () => {},
}

const nothingYet = () => EMPTY

/**
 * Branche un écran sur une requête tenue à jour. Une autre `key` est une autre
 * requête : on repart de zéro, sans montrer les données de la précédente.
 * `spec` n'est lu qu'au changement de clé : tout ce dont il dépend doit y
 * figurer. Une clé null ne demande rien.
 */
export function useLiveQuery<T>(key: string | null, spec: LiveQuerySpec<T>) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: la clé identifie la requête
  const query = useMemo<LiveQuery<T>>(
    () => (supabase === null || key === null ? IDLE : createLiveQuery(supabaseFeed, spec)),
    [key],
  )
  const { data, error } = useSyncExternalStore(query.subscribe, query.getSnapshot, nothingYet)
  return { data, error, reload: query.reload }
}
