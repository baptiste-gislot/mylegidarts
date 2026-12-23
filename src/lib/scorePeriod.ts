/** Fenêtre affichée par la courbe des scores, toujours terminée aujourd'hui. */
export type ScorePeriod = 'semaine' | 'mois' | 'annee' | 'tout'

export const SCORE_PERIODS: { id: ScorePeriod; label: string; empty: string }[] = [
  { id: 'semaine', label: 'Semaine', empty: 'Aucune partie sur les 7 derniers jours.' },
  { id: 'mois', label: 'Mois', empty: 'Aucune partie sur les 30 derniers jours.' },
  { id: 'annee', label: 'Année', empty: 'Aucune partie sur les 12 derniers mois.' },
  { id: 'tout', label: 'Tout', empty: 'Aucune partie.' },
]

const PERIOD_DAYS = { semaine: 7, mois: 30, annee: 365 }
/** « Tout » part de la première partie, sans descendre sous une semaine. */
const MIN_DAYS = 7
const DAY_MS = 86_400_000

/** Écart minimal entre deux parties, en pixels : en dessous, on ne les vise plus au survol. */
export const GAME_GAP = 12
/** Largeur minimale d'une journée sans partie quand la courbe défile. */
const IDLE_DAY_WIDTH = 2

/** Minuit, heure locale, `offset` jours après `date`. */
function dayStart(date: Date, offset = 0): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset)
}

/** Jours de calendrier entre deux dates. L'arrondi absorbe les journées de 23 h et 25 h. */
function daysBetween(from: Date, to: Date): number {
  return Math.round((dayStart(to).getTime() - dayStart(from).getTime()) / DAY_MS)
}

export interface PeriodDay<T> {
  date: Date
  sessions: T[]
}

/**
 * Tous les jours de la période, avec ou sans partie, jusqu'à aujourd'hui.
 * Attend les sessions de la plus ancienne à la plus récente.
 */
export function periodDays<T extends { created_at: string }>(
  sessions: T[],
  period: ScorePeriod,
  now: Date,
): PeriodDay<T>[] {
  const count =
    period !== 'tout'
      ? PERIOD_DAYS[period]
      : sessions.length === 0
        ? MIN_DAYS
        : Math.max(MIN_DAYS, daysBetween(new Date(sessions[0].created_at), now) + 1)
  const first = dayStart(now, 1 - count)
  const days: PeriodDay<T>[] = Array.from({ length: count }, (_, i) => ({
    date: dayStart(first, i),
    sessions: [],
  }))
  for (const session of sessions) {
    days[daysBetween(first, new Date(session.created_at))]?.sessions.push(session)
  }
  return days
}

export interface TimelineLayout<T> {
  /** Largeur totale : plus grande que la place disponible quand la courbe doit défiler. */
  width: number
  /** Milieu de chaque journée. */
  days: { date: Date; x: number }[]
  games: { session: T; x: number }[]
}

/**
 * Répartit les journées sur la largeur disponible. À largeur égale tant que
 * tout tient ; une journée chargée s'élargit pour garder GAME_GAP entre ses
 * parties, d'abord aux dépens des journées creuses, puis en débordant.
 */
export function layoutTimeline<T>(days: PeriodDay<T>[], available: number): TimelineLayout<T> {
  const needs = days.map((day) => day.sessions.length * GAME_GAP)
  const fits = needs.reduce((sum, need) => sum + need, 0) <= available
  // Peu de parties sur une longue période : les journées creuses cèdent autant
  // de place qu'il faut, seules les parties peuvent faire défiler la courbe.
  const idleWidth = fits ? 0 : IDLE_DAY_WIDTH
  let base = available / days.length
  for (;;) {
    const crowded = needs.filter((need) => need > base)
    if (crowded.length === 0 || crowded.length === days.length) break
    const left = available - crowded.reduce((sum, need) => sum + need, 0)
    const next = Math.max(idleWidth, left / (days.length - crowded.length))
    if (next >= base) break
    base = next
  }

  let x = 0
  const layout: TimelineLayout<T> = { width: available, days: [], games: [] }
  days.forEach((day, i) => {
    const width = Math.max(base, needs[i])
    layout.days.push({ date: day.date, x: x + width / 2 })
    day.sessions.forEach((session, k) => {
      layout.games.push({ session, x: x + ((k + 0.5) / day.sessions.length) * width })
    })
    x += width
  })
  // Un reste d'arrondi ne doit pas faire apparaître une barre de défilement.
  if (x > available + 1) layout.width = Math.ceil(x)
  return layout
}

/** Dates à écrire sous l'axe : d'aujourd'hui vers le passé, espacées d'au moins `gap` pixels. */
export function axisTicks<D extends { x: number }>(days: D[], gap: number, minX: number): D[] {
  const ticks: D[] = []
  for (let i = days.length - 1; i >= 0 && days[i].x >= minX; i--) {
    if (ticks.length === 0 || ticks[0].x - days[i].x >= gap) ticks.unshift(days[i])
  }
  return ticks
}
