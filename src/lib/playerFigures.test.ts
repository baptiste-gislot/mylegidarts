import { describe, expect, it } from 'vitest'
import { playerFigures } from './playerFigures'
import type { PlayerMonthStats } from './useLeague'

const month = (player_id: string, over: Partial<PlayerMonthStats>): PlayerMonthStats => ({
  player_id,
  month: '2026-12-01',
  sessions_count: 1,
  best_total: 100,
  worst_total: 100,
  sum_total: 100,
  best_volley: 60,
  count_180: 0,
  ...over,
})

describe('playerFigures', () => {
  it('réunit tous les mois du joueur, et lui seul', () => {
    const stats = [
      month('a', { sessions_count: 3, best_total: 300, sum_total: 600, count_180: 1 }),
      month('a', { sessions_count: 1, best_total: 220, sum_total: 220, best_volley: 140 }),
      month('b', { best_total: 500, sum_total: 500 }),
    ]
    expect(playerFigures(stats, 'a').map((f) => f.value)).toEqual([300, 205, 140, 1])
  })

  it('ne présente aucun chiffre pour un débutant', () => {
    expect(playerFigures([month('b', {})], 'a')).toEqual([])
  })
})
