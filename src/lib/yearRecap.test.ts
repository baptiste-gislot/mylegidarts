import { describe, expect, it } from 'vitest'
import { MIN_RANKED_GAMES } from './ranking'
import { type RecapSession, recapYear, yearRecap } from './yearRecap'

const session = (
  player_id: string,
  total: number,
  created_at: string,
  count_180 = 0,
): RecapSession => ({
  player_id,
  total,
  created_at,
  count_180,
})

describe('recapYear', () => {
  it('raconte l’année qui s’achève en décembre et celle qui vient de finir en janvier', () => {
    expect(recapYear(new Date('2026-12-10T12:00:00Z'))).toBe(2026)
    expect(recapYear(new Date('2027-01-15T12:00:00Z'))).toBe(2026)
    expect(recapYear(new Date('2026-06-15T12:00:00Z'))).toBeNull()
  })

  it('suit l’heure de Paris au passage de l’année', () => {
    // 31 décembre 23h30 UTC = 1er janvier 0h30 à Paris : on est en janvier.
    expect(recapYear(new Date('2026-12-31T23:30:00Z'))).toBe(2026)
    expect(recapYear(new Date('2026-11-30T23:30:00Z'))).toBe(2026)
  })
})

describe('yearRecap', () => {
  it('ne garde que les parties de l’année', () => {
    expect(yearRecap([session('a', 300, '2025-12-31T12:00:00Z')], 2026)).toBeNull()
  })

  it('compte parties, joueurs et 180, et trouve record et assidu', () => {
    const recap = yearRecap(
      [
        session('a', 300, '2026-03-01T12:00:00Z', 1),
        session('a', 200, '2026-03-02T12:00:00Z'),
        session('b', 420, '2026-04-01T12:00:00Z', 2),
      ],
      2026,
    )!
    expect(recap).toMatchObject({ year: 2026, games: 3, players: 2, count180: 3 })
    expect(recap.best).toEqual({ ids: ['b'], value: 420 })
    expect(recap.mostGames).toEqual({ ids: ['a'], value: 2 })
  })

  it('la meilleure moyenne exige le minimum de parties du classement', () => {
    const few = yearRecap([session('a', 500, '2026-05-01T12:00:00Z')], 2026)!
    expect(few.bestAverage).toBeNull()
    const enough = yearRecap(
      Array.from({ length: MIN_RANKED_GAMES }, (_, i) =>
        session('a', 200 + i * 10, `2026-05-0${i + 1}T12:00:00Z`),
      ),
      2026,
    )!
    expect(enough.bestAverage).toEqual({ ids: ['a'], value: 220 })
  })
})
