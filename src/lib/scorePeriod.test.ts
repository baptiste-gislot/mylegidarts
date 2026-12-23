import { describe, expect, it } from 'vitest'
import { axisTicks, GAME_GAP, layoutTimeline, periodDays } from './scorePeriod'

const now = new Date(2026, 11, 23, 15, 0)
const at = (year: number, month: number, day: number, hour = 12) => ({
  created_at: new Date(year, month - 1, day, hour).toISOString(),
})

describe('periodDays', () => {
  it('garde les 7 derniers jours, aujourd’hui compris', () => {
    const before = at(2026, 12, 16, 23)
    const first = at(2026, 12, 17, 0)
    const today = at(2026, 12, 23, 14)
    const days = periodDays([before, first, today], 'semaine', now)
    expect(days.map((d) => d.date.getDate())).toEqual([17, 18, 19, 20, 21, 22, 23])
    expect(days[0].sessions).toEqual([first])
    expect(days[6].sessions).toEqual([today])
    expect(days.flatMap((d) => d.sessions)).toHaveLength(2)
  })

  it('élargit la fenêtre à 30 jours puis à 365', () => {
    const sessions = [at(2025, 12, 23), at(2025, 12, 24), at(2026, 11, 23), at(2026, 11, 24)]
    const shown = (period: 'mois' | 'annee') =>
      periodDays(sessions, period, now).flatMap((d) => d.sessions)
    expect(shown('mois')).toEqual([sessions[3]])
    expect(shown('annee')).toEqual(sessions.slice(1))
  })

  it('part de la première partie pour « Tout »', () => {
    const sessions = [at(2024, 3, 1), at(2026, 12, 23)]
    const days = periodDays(sessions, 'tout', now)
    expect(days[0].date).toEqual(new Date(2024, 2, 1))
    expect(days[0].sessions).toEqual([sessions[0]])
    expect(days.at(-1)!.sessions).toEqual([sessions[1]])
  })

  it('montre au moins une semaine pour « Tout »', () => {
    expect(periodDays([at(2026, 12, 23)], 'tout', now)).toHaveLength(7)
    expect(periodDays([], 'tout', now)).toHaveLength(7)
  })
})

describe('layoutTimeline', () => {
  const day = (count: number) => ({
    date: now,
    sessions: Array.from({ length: count }, (_, i) => i),
  })
  const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i])

  it('donne la même largeur à chaque journée quand tout tient', () => {
    const layout = layoutTimeline([day(1), day(0), day(2)], 300)
    expect(layout.width).toBe(300)
    expect(layout.days.map((d) => d.x)).toEqual([50, 150, 250])
    expect(layout.games.map((g) => g.x)).toEqual([50, 225, 275])
  })

  it('prend d’abord la place des journées creuses, sans défiler', () => {
    const layout = layoutTimeline([day(0), day(6), day(0)], 120)
    expect(layout.width).toBe(120)
    expect(layout.games[1].x - layout.games[0].x).toBeCloseTo(GAME_GAP)
    expect(layout.days[2].x).toBeCloseTo(120 - 12)
  })

  it('ne défile pas pour quelques parties sur une longue période', () => {
    const days = Array.from({ length: 500 }, (_, i) => day(i % 125 === 0 ? 1 : 0))
    expect(layoutTimeline(days, 267).width).toBe(267)
  })

  it('déborde quand les parties ne tiennent plus', () => {
    const layout = layoutTimeline([day(10), day(0), day(10)], 100)
    expect(layout.width).toBeGreaterThanOrEqual(20 * GAME_GAP)
    for (const gap of gaps(layout.games.map((g) => g.x))) {
      expect(gap).toBeGreaterThanOrEqual(GAME_GAP - 0.001)
    }
  })
})

describe('axisTicks', () => {
  it('part d’aujourd’hui et respecte l’écart et la marge', () => {
    const days = [0, 10, 20, 30, 40, 50].map((x) => ({ x }))
    expect(axisTicks(days, 20, 5).map((d) => d.x)).toEqual([10, 30, 50])
  })
})
