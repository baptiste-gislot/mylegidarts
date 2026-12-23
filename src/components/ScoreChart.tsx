import { type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef, useState } from 'react'
import {
  axisTicks,
  layoutTimeline,
  type PeriodDay,
  periodDays,
  SCORE_PERIODS,
  type ScorePeriod,
} from '@/lib/scorePeriod'
import type { SessionRow } from '@/lib/useLeague'

interface ScoreChartProps {
  /** Sessions du joueur, de la plus ancienne à la plus récente. */
  sessions: SessionRow[]
}

/** En haut, la place de l'infobulle : la zone qui défile couperait ce qui en dépasse. */
const PAD = { top: 48, right: 36, bottom: 8, left: 16 }

const pointFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const pastYearPointFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const weekdayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const pastYearDayFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
})

export function ScoreChart({ sessions }: ScoreChartProps) {
  const [period, setPeriod] = useState<ScorePeriod>('mois')
  const days = periodDays(sessions, period, new Date())

  return (
    <>
      <div className="chips chips--scope" role="radiogroup" aria-label="Période de la courbe">
        {SCORE_PERIODS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={period === id}
            className={period === id ? 'chip chip--on' : 'chip'}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {days.some((day) => day.sessions.length > 0) ? (
        <figure className="chart">
          <Curve key={period} days={days} period={period} />
        </figure>
      ) : (
        <p className="empty">{SCORE_PERIODS.find((p) => p.id === period)!.empty}</p>
      )}
    </>
  )
}

interface CurveProps {
  days: PeriodDay<SessionRow>[]
  period: ScorePeriod
}

interface ActivePoint {
  id: string
  /** Place du point dans la partie visible, de 0 à 1 : l'infobulle se décale d'autant. */
  anchor: number
}

function Curve({ days, period }: CurveProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(0)
  const [activePoint, setActivePoint] = useState<ActivePoint | null>(null)

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const measure = () => setViewport(scroller.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  const layout = layoutTimeline(days, Math.max(0, viewport - PAD.left - PAD.right))
  const width = layout.width + PAD.left + PAD.right
  const scrollable = width > viewport

  // Les parties récentes d'abord : une courbe qui déborde s'ouvre sur sa fin.
  useLayoutEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = width
  }, [width])

  const innerH = Math.min(180, Math.max(90, viewport * 0.24))
  const height = PAD.top + innerH + PAD.bottom
  const thisYear = new Date().getFullYear()
  const max = Math.max(...layout.games.map(({ session }) => session.total))
  const y = (total: number) => PAD.top + innerH - (total / Math.max(1, max)) * innerH
  const points = layout.games.map(({ session, x }) => {
    const date = new Date(session.created_at)
    return {
      id: session.id,
      total: session.total,
      date: (date.getFullYear() === thisYear ? pointFormat : pastYearPointFormat).format(date),
      cx: PAD.left + x,
      cy: y(session.total),
    }
  })
  const best = points.find((p) => p.total === max)!
  const last = points[points.length - 1]
  const activeIndex = points.findIndex((p) => p.id === activePoint?.id)
  const active = activeIndex === -1 ? null : points[activeIndex]
  const spoken = active ?? last

  const ticks =
    period === 'semaine' ? axisTicks(layout.days, 34, 0) : axisTicks(layout.days, 76, 28 - PAD.left)

  function tickLabel(date: Date): string {
    if (period === 'semaine') return weekdayFormat.format(date)
    return (date.getFullYear() === thisYear ? dayFormat : pastYearDayFormat).format(date)
  }

  function activate(point: (typeof points)[number]) {
    const scroller = scrollerRef.current
    if (!scroller) return
    const anchor = (point.cx - scroller.scrollLeft) / scroller.clientWidth
    setActivePoint({ id: point.id, anchor: Math.min(1, Math.max(0, anchor)) })
  }

  /** Active le point le plus proche ; l'horizontale prime, on vise d'abord une date. */
  function track(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - box.left
    const py = event.clientY - box.top
    const distance = (p: { cx: number; cy: number }) => Math.hypot((p.cx - px) * 3, p.cy - py)
    activate(points.reduce((a, b) => (distance(b) < distance(a) ? b : a)))
  }

  /** Au clavier, le point visé peut être hors de la partie visible : on l'y ramène. */
  function reveal(point: (typeof points)[number]) {
    const scroller = scrollerRef.current
    if (!scroller) return
    const offset = point.cx - scroller.scrollLeft
    if (offset < PAD.left || offset > scroller.clientWidth - PAD.left) {
      scroller.scrollLeft = point.cx - scroller.clientWidth / 2
    }
    activate(point)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const from = activeIndex === -1 ? points.length - 1 : activeIndex
    const targets: Record<string, number> = {
      ArrowLeft: from - 1,
      ArrowDown: from - 1,
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      Home: 0,
      End: points.length - 1,
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    reveal(points[Math.min(points.length - 1, Math.max(0, target))])
  }

  return (
    <div className="chart__scroller" ref={scrollerRef}>
      {/* Tant que la largeur n'est pas mesurée, rien à dessiner. */}
      {viewport > 0 && (
        <>
          <div
            className={scrollable ? 'chart__plot chart__plot--wide' : 'chart__plot'}
            style={{ width, height }}
            role="slider"
            tabIndex={0}
            aria-label="Évolution des scores de partie"
            aria-valuemin={1}
            aria-valuemax={points.length}
            aria-valuenow={points.indexOf(spoken) + 1}
            aria-valuetext={`${spoken.date} : ${spoken.total} points`}
            onPointerDown={track}
            onPointerMove={track}
            onPointerLeave={(event) => {
              // Au doigt, lever la main déclenche aussi « leave » : la valeur doit rester lisible.
              if (event.pointerType !== 'touch') setActivePoint(null)
            }}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) reveal(last)
            }}
            onBlur={() => setActivePoint(null)}
            onKeyDown={navigate}
          >
            <svg width={width} height={height} aria-hidden="true">
              {/* repères discrets : ligne de base et niveau du meilleur score */}
              <line
                x1={PAD.left}
                y1={y(0)}
                x2={width - PAD.right}
                y2={y(0)}
                className="chart__grid"
              />
              <line
                x1={PAD.left}
                y1={y(max)}
                x2={width - PAD.right}
                y2={y(max)}
                className="chart__grid chart__grid--dashed"
              />
              {active && (
                <line
                  x1={active.cx}
                  y1={PAD.top}
                  x2={active.cx}
                  y2={y(0)}
                  className="chart__cursor"
                />
              )}

              <polyline
                className="chart__line"
                points={points.map((p) => `${p.cx},${p.cy}`).join(' ')}
              />

              {points.map((p) => (
                <circle
                  key={p.id}
                  cx={p.cx}
                  cy={p.cy}
                  r={p === best ? 6 : 4}
                  className={p === best ? 'chart__dot chart__dot--record' : 'chart__dot'}
                />
              ))}
              {active && (
                <circle
                  cx={active.cx}
                  cy={active.cy}
                  r={7}
                  className="chart__dot chart__dot--active"
                />
              )}

              {/* labels sélectifs : le meilleur et le dernier score, sauf si l'infobulle les donne déjà */}
              {best !== active && (
                <text x={best.cx} y={best.cy - 12} className="chart__label" textAnchor="middle">
                  {max}
                </text>
              )}
              {last !== best && last !== active && (
                <text x={last.cx + 10} y={last.cy + 5} className="chart__label chart__label--muted">
                  {last.total}
                </text>
              )}
            </svg>

            {active && activePoint && (
              <div
                className="chart__tip"
                style={{
                  left: active.cx,
                  top: active.cy,
                  // Décalée d'autant que le point est à droite : jamais hors de la partie visible.
                  transform: `translate(${-activePoint.anchor * 100}%, calc(-100% - 12px))`,
                }}
              >
                <b className="chart__tip-score">{active.total}</b>
                <span>{active.date}</span>
              </div>
            )}
          </div>
          <div className="chart__axis" style={{ width }} aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick.date.getTime()} style={{ left: PAD.left + tick.x }}>
                {tickLabel(tick.date)}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
