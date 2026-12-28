'use client'

import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LiveSummary } from './match/inProgress'
import { supabase } from './supabaseClient'
import { keepAlive, WATCHDOG_INTERVAL_MS } from './sync/keepAlive'
import { channelHealthy, onReconnectHints, openLink } from './sync/supabaseFeed'

/** Une partie en cours, diffusée via Supabase Realtime Presence, prête à afficher. */
export interface LiveMatch extends LiveSummary {
  /** Horodatage de la diffusion : sert à ne garder que l'état le plus récent. */
  updatedAt: string
}

const CHANNEL = 'live-matches'

/**
 * Côté tireur : diffuse l'état de la partie après chaque fléchette.
 * La présence expire d'elle-même si l'appareil se déconnecte —
 * aucune donnée à nettoyer côté base.
 *
 * Fiabilité : chaque diffusion est acquittée (deux échecs → canal
 * reconstruit), un canal en erreur est reconstruit avec backoff, et le
 * dernier état est re-signalé au retour au premier plan puis, en dernier
 * recours, par le chien de garde — la partie réapparaît chez les spectateurs
 * sans qu'aucune fléchette n'ait besoin d'être lancée.
 */
export function useLiveMatchPublisher() {
  const channelRef = useRef<RealtimeChannel | null>(null)
  const readyRef = useRef(false)
  const pendingRef = useRef<LiveMatch | null>(null)
  const trackFailuresRef = useRef(0)
  const rebuildTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rebuildDelayRef = useRef(1_000)
  const ensureChannelRef = useRef<(() => void) | null>(null)

  /** Jette le canal donné, s'il est encore le canal courant. */
  const discard = useCallback((channel: RealtimeChannel | null) => {
    if (channel === null || channelRef.current !== channel) return
    channelRef.current = null
    readyRef.current = false
    trackFailuresRef.current = 0
    if (supabase) void supabase.removeChannel(channel)
  }, [])

  /** Diffuse en vérifiant l'acquittement : un canal qui ment est reconstruit. */
  const trackOn = useCallback(
    (channel: RealtimeChannel, match: LiveMatch) => {
      void channel.track(match).then((result) => {
        if (channelRef.current !== channel) return
        if (result === 'ok') {
          trackFailuresRef.current = 0
          return
        }
        trackFailuresRef.current += 1
        if (trackFailuresRef.current >= 2) {
          discard(channel)
          ensureChannelRef.current?.()
        }
      })
    },
    [discard],
  )

  const ensureChannel = useCallback(() => {
    const pending = pendingRef.current
    if (!supabase || pending === null || channelRef.current !== null) return
    const channel = supabase.channel(CHANNEL, {
      config: { presence: { key: pending.id } },
    })
    channelRef.current = channel
    channel.subscribe((status) => {
      if (channelRef.current !== channel) return // fermeture volontaire via stop()
      if (status === 'SUBSCRIBED') {
        readyRef.current = true
        rebuildDelayRef.current = 1_000
        if (pendingRef.current) trackOn(channel, pendingRef.current)
        return
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        // Canal mort : reconstruction avec backoff borné — assez vite pour
        // que la présence revienne, sans marteler un serveur en difficulté.
        discard(channel)
        if (rebuildTimerRef.current !== null) clearTimeout(rebuildTimerRef.current)
        rebuildTimerRef.current = setTimeout(() => {
          rebuildTimerRef.current = null
          ensureChannelRef.current?.()
        }, rebuildDelayRef.current)
        rebuildDelayRef.current = Math.min(rebuildDelayRef.current * 2, 8_000)
      }
    })
  }, [discard, trackOn])

  useEffect(() => {
    ensureChannelRef.current = ensureChannel
  }, [ensureChannel])

  const publish = useCallback(
    (input: LiveSummary) => {
      if (!supabase) return
      const match: LiveMatch = { ...input, updatedAt: new Date().toISOString() }
      pendingRef.current = match
      ensureChannel()
      if (readyRef.current && channelRef.current) trackOn(channelRef.current, match)
    },
    [ensureChannel, trackOn],
  )

  /**
   * Remise sur pied : reconstruit un canal malade, et re-signale la présence
   * même sur canal sain — elle a pu expirer côté serveur pendant un gel de
   * l'onglet (téléphone verrouillé entre deux volées).
   */
  const heal = useCallback(() => {
    if (pendingRef.current === null) return
    if (!channelHealthy(channelRef.current)) {
      discard(channelRef.current)
      ensureChannel()
    } else if (readyRef.current && channelRef.current) {
      trackOn(channelRef.current, pendingRef.current)
    }
  }, [discard, ensureChannel, trackOn])

  useEffect(() => onReconnectHints(heal), [heal])
  useEffect(() => {
    const watchdog = setInterval(heal, WATCHDOG_INTERVAL_MS)
    return () => clearInterval(watchdog)
  }, [heal])

  const stop = useCallback(() => {
    const channel = channelRef.current
    // Nullifier avant removeChannel : le statut CLOSED déclenché par la
    // fermeture volontaire ne doit pas être pris pour une panne.
    channelRef.current = null
    readyRef.current = false
    pendingRef.current = null
    trackFailuresRef.current = 0
    if (rebuildTimerRef.current !== null) {
      clearTimeout(rebuildTimerRef.current)
      rebuildTimerRef.current = null
    }
    if (channel && supabase) {
      void supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => stop, [stop])

  return { publish, stop }
}

/** Les parties diffusées, de la plus ancienne à la plus récente, une ligne par partie. */
export function freshestMatches(metas: Partial<LiveMatch>[]): LiveMatch[] {
  // Presence peut laisser plusieurs états empilés pour une même partie
  // (un par track/reconnexion) : on ne garde que le plus récent par id.
  const freshest = new Map<string, LiveMatch>()
  for (const { id, startedAt, updatedAt, finished, round, rows } of metas) {
    // Un tireur resté sur une ancienne version diffuse un autre format.
    if (!id || !startedAt || !Array.isArray(rows)) continue
    const match: LiveMatch = {
      id,
      startedAt,
      updatedAt: updatedAt ?? startedAt,
      finished: finished ?? false,
      round: round ?? '',
      rows,
    }
    const known = freshest.get(id)
    if (!known || match.updatedAt >= known.updatedAt) freshest.set(id, match)
  }
  return [...freshest.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt))
}

/**
 * Côté spectateurs : la liste des parties en cours, mise à jour en direct.
 * Un canal neuf resynchronise toute la présence : jamais de direct figé.
 */
export function useLiveMatches(): LiveMatch[] {
  const [matches, setMatches] = useState<LiveMatch[]>([])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    return keepAlive({
      onWake: onReconnectHints,
      open: (lost) => {
        const channel = client.channel(CHANNEL)
        channel.on('presence', { event: 'sync' }, () => {
          setMatches(freshestMatches(Object.values(channel.presenceState<LiveMatch>()).flat()))
        })
        return openLink(channel, lost)
      },
    })
  }, [])

  return matches
}
