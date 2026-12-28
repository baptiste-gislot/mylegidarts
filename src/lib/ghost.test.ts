import { describe, expect, it } from 'vitest'
import { type Ghost, gapCall, ghostGap, ghostOptions } from './ghost'
import type { Dart } from './scoring'
import type { PlayerMonthStats } from './useLeague'

const month = (player_id: string, key: string, best_total: number, sessions_count = 5) =>
  ({ player_id, month: key, best_total, sessions_count }) as PlayerMonthStats

describe('ghostOptions', () => {
  const stats = [
    month('lea', '2026-11', 520),
    month('lea', '2026-12', 300),
    month('cesar', '2026-12', 410),
    month('greg', '2026-12', 600, 2),
  ]

  it('propose son record, tous mois confondus, et le leader classé du mois', () => {
    expect(ghostOptions(stats, 'lea', '2026-12')).toEqual([
      { kind: 'record', playerId: 'lea', total: 520 },
      { kind: 'leader', playerId: 'cesar', total: 410 },
    ])
  })

  it('ne propose pas au leader de s’affronter deux fois', () => {
    expect(ghostOptions(stats, 'cesar', '2026-12').map((o) => o.kind)).toEqual(['record'])
  })

  it('propose le leader à qui n’a jamais joué, et rien sans personne', () => {
    expect(ghostOptions(stats, 'nouveau', '2026-12').map((o) => o.kind)).toEqual(['leader'])
    expect(ghostOptions([], 'lea', '2026-12')).toEqual([])
  })
})

it('compare à nombre de fléchettes égal', () => {
  const t20: Dart = { sector: 20, mult: 3 }
  const s1: Dart = { sector: 1, mult: 1 }
  const ghost = { darts: [t20, s1, t20] } as Ghost
  expect(ghostGap(ghost, [])).toBe(0)
  expect(ghostGap(ghost, [s1])).toBe(-59)
  expect(ghostGap(ghost, [t20, t20])).toBe(59)
})

it('dit l’écart en toutes lettres', () => {
  expect(gapCall(12)).toBe('12 points d’avance sur le fantôme.')
  expect(gapCall(-1)).toBe('1 point de retard sur le fantôme.')
  expect(gapCall(0)).toBe('À égalité avec le fantôme.')
})
