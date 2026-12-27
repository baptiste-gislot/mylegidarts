import type { PlayerMonthStats } from './useLeague'

export interface PlayerFigure {
  label: string
  value: number
}

/** Les chiffres de présentation d'un joueur au défi, tous mois confondus ; vide s'il n'a jamais joué. */
export function playerFigures(stats: PlayerMonthStats[], playerId: string): PlayerFigure[] {
  const own = stats.filter((s) => s.player_id === playerId)
  const games = own.reduce((sum, s) => sum + s.sessions_count, 0)
  if (games === 0) return []
  return [
    { label: 'Record', value: Math.max(...own.map((s) => s.best_total)) },
    { label: 'Moyenne', value: Math.round(own.reduce((sum, s) => sum + s.sum_total, 0) / games) },
    { label: 'Meilleure volée', value: Math.max(...own.map((s) => s.best_volley)) },
    { label: '180', value: own.reduce((sum, s) => sum + s.count_180, 0) },
  ]
}
