import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../supabaseClient'
import type { Link } from './keepAlive'
import type { Feed } from './liveQuery'

/**
 * Appelle `callback` quand l'onglet « revient à la vie » : retour au premier
 * plan, restauration depuis le bfcache (iOS), focus, retour du réseau.
 * Débouncé : ces événements arrivent souvent en rafale au déverrouillage.
 * Retourne la fonction de nettoyage.
 */
export function onReconnectHints(callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const fire = () => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(callback, 250)
  }
  const whenVisible = () => {
    if (document.visibilityState === 'visible') fire()
  }
  document.addEventListener('visibilitychange', whenVisible)
  window.addEventListener('pageshow', whenVisible)
  window.addEventListener('focus', whenVisible)
  window.addEventListener('online', fire)
  return () => {
    if (timer !== null) clearTimeout(timer)
    document.removeEventListener('visibilitychange', whenVisible)
    window.removeEventListener('pageshow', whenVisible)
    window.removeEventListener('focus', whenVisible)
    window.removeEventListener('online', fire)
  }
}

/** Un canal est sain quand le socket est connecté ET le canal joint. */
export function channelHealthy(channel: RealtimeChannel | null): boolean {
  if (channel === null || supabase === null) return false
  return supabase.realtime.isConnected() && channel.state === 'joined'
}

/** Ouvre un canal déjà garni de ses écoutes. */
export function openLink(channel: RealtimeChannel, lost: () => void): Link {
  channel.subscribe((status) => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') lost()
  })
  return {
    healthy: () => channelHealthy(channel),
    close: () => void supabase?.removeChannel(channel),
  }
}

/**
 * Numérote les canaux : deux écrans peuvent écouter la même table en même
 * temps, et supabase-js lève une erreur si deux abonnés partagent un nom.
 */
let channelCount = 0

export const supabaseFeed: Feed = {
  watch: (tables, { change, lost }) => {
    if (!supabase) throw new Error('Supabase n’est pas configuré.')
    const channel = supabase.channel(`${tables.join('+')}-${++channelCount}`)
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, change)
    }
    return openLink(channel, lost)
  },
  onWake: onReconnectHints,
}
