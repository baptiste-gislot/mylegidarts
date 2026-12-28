import { MIN_RANKED_GAMES } from './ranking'
import { DARTS_PER_SESSION, type Dart, sessionTotal } from './scoring'
import { supabase } from './supabaseClient'
import type { PlayerMonthStats } from './useLeague'

/** L'identifiant du fantôme dans le récapitulatif : il n'existe pas en base. */
export const GHOST_ID = 'fantome'

/** Une partie passée que l'on peut affronter. */
export interface GhostOption {
  kind: 'record' | 'leader'
  playerId: string
  total: number
}

/** Le fantôme d'une partie : ses douze fléchettes d'alors, rejouées une à une. */
export interface Ghost extends GhostOption {
  /** Le joueur qui l'affronte. */
  challenger: string
  name: string
  darts: Dart[]
  createdAt: string
}

/** Sa meilleure partie, et celle du leader du défi du mois si c'est quelqu'un d'autre. */
export function ghostOptions(
  stats: PlayerMonthStats[],
  playerId: string,
  month: string,
): GhostOption[] {
  const own = stats.filter((s) => s.player_id === playerId)
  const [leader] = stats
    .filter((s) => s.month === month && s.sessions_count >= MIN_RANKED_GAMES)
    .sort((a, b) => b.best_total - a.best_total || a.sessions_count - b.sessions_count)
  return [
    ...(own.length > 0
      ? [{ kind: 'record' as const, playerId, total: Math.max(...own.map((s) => s.best_total)) }]
      : []),
    ...(leader && leader.player_id !== playerId
      ? [{ kind: 'leader' as const, playerId: leader.player_id, total: leader.best_total }]
      : []),
  ]
}

/** Va chercher les fléchettes de la partie à affronter ; null si elle est introuvable. */
export async function summonGhost(
  option: GhostOption,
  challenger: string,
  name: string,
): Promise<Ghost | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('sessions')
    .select('darts, created_at')
    .eq('player_id', option.playerId)
    .eq('mode', 'volees')
    .is('powers', null)
    .eq('total', option.total)
    .order('created_at', { ascending: false })
    .limit(1)
  const row = data?.[0] as { darts: Dart[]; created_at: string } | undefined
  if (error || row?.darts.length !== DARTS_PER_SESSION) return null
  return { ...option, challenger, name, darts: row.darts, createdAt: row.created_at }
}

/** L'avance du joueur sur le fantôme, à nombre de fléchettes égal. */
export function ghostGap(ghost: Ghost, own: Dart[]): number {
  return sessionTotal(own) - sessionTotal(ghost.darts.slice(0, own.length))
}

/** L'écart, dit par l'annonceur à la fin d'une volée. */
export function gapCall(gap: number): string {
  if (gap === 0) return 'À égalité avec le fantôme.'
  const points = `${Math.abs(gap)} point${Math.abs(gap) > 1 ? 's' : ''}`
  return gap > 0 ? `${points} d’avance sur le fantôme.` : `${points} de retard sur le fantôme.`
}
