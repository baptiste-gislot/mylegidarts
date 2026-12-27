'use client'

import { useEffect, useRef, useState } from 'react'
import type { Stage } from '@/lib/board3d/stage'
import { type Impact, impactOf } from '@/lib/realBoard'
import { type Dart, dartLabel, dartValue } from '@/lib/scoring'

/** La couleur des fléchettes de chacun, dans l'ordre de passage. */
const FLIGHT_COLORS = ['#ffd23f', '#e5383b', '#3fa7ff', '#2fd17c', '#ff8a3d', '#b98cff']
const flightColor = (player: number) => FLIGHT_COLORS[player % FLIGHT_COLORS.length]

/** Le temps de lire la volée achevée avant de retirer ses fléchettes. */
const SETTLE_MS = 1600

interface Board3DProps {
  /** Volée en cours (null = emplacement vide). */
  volley: (Dart | null)[]
  /** Dernière volée achevée : elle reste plantée un instant quand la main passe. */
  lastVolley: { player: number; darts: Dart[] } | null
  /** Rang du joueur à la cible. */
  thrower: number
  onThrow: (dart: Dart) => void
  /** La 3D ne démarre pas, ou s'est arrêtée. */
  onFail: () => void
}

const impactsOf = (darts: (Dart | null)[]): Impact[] =>
  darts.flatMap((dart) => (dart ? (impactOf(dart) ?? []) : []))

/**
 * La cible 3D de l'écran de partie : le plateau en fond d'écran, et la zone
 * où l'on vise à la loupe. Three.js n'est chargé qu'ici, à l'usage.
 */
export function Board3D({ volley, lastVolley, thrower, onThrow, onFail }: Board3DProps) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const aimRef = useRef<HTMLParagraphElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [ready, setReady] = useState(false)

  const handlers = useRef({ onThrow, onFail })
  useEffect(() => {
    handlers.current = { onThrow, onFail }
  })

  useEffect(() => {
    const container = sceneRef.current
    const region = regionRef.current
    if (!container || !region) return
    let cancelled = false
    let stage: Stage | null = null

    const start = async () => {
      const [{ createStage }] = await Promise.all([
        import('@/lib/board3d/stage'),
        // Les numéros de la cible sont peints dans la fonte d'affichage.
        document.fonts.ready,
      ])
      if (cancelled) return
      stage = createStage({
        container,
        region,
        adaptive: true,
        onAim: (dart, x, y) => {
          const label = aimRef.current
          if (!label) return
          label.hidden = dart === null
          if (!dart) return
          label.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`
          label.textContent =
            dart.sector === 0 ? 'Raté' : `${dartLabel(dart)} · ${dartValue(dart)} pts`
        },
        onPick: (impact) => handlers.current.onThrow(impact),
        onLost: () => handlers.current.onFail(),
      })
      stageRef.current = stage
      setReady(true)
    }
    void start().catch(() => {
      if (!cancelled) handlers.current.onFail()
    })

    return () => {
      cancelled = true
      stage?.dispose()
      stageRef.current = null
      setReady(false)
    }
  }, [])

  // La cible suit la partie. Comparer le contenu, pas les tableaux : ils sont
  // reconstruits à chaque rendu, et la volée achevée se replanterait.
  const scene = JSON.stringify({ volley, lastVolley, thrower } satisfies Partial<Board3DProps>)
  /** Dernière volée achevée déjà montrée ; null tant que rien n'est affiché. */
  const settledRef = useRef<string | null>(null)
  const settlingRef = useRef(false)
  useEffect(() => {
    const stage = stageRef.current
    if (!ready || !stage) {
      settledRef.current = null
      return
    }
    const next = JSON.parse(scene) as Pick<Board3DProps, 'volley' | 'lastVolley' | 'thrower'>
    const color = flightColor(next.thrower)
    const settled = JSON.stringify(next.lastVolley)
    const first = settledRef.current === null
    const passed = !first && settledRef.current !== settled
    settledRef.current = settled

    const current = impactsOf(next.volley)
    const thrown = next.volley.filter(Boolean).length
    if (thrown > 0 || !passed || !next.lastVolley) {
      // Première fléchette d'une volée : la cible se vide d'abord, même si elle
      // tombe exactement où était une précédente.
      if (settlingRef.current && thrown === 1) stage.show([], color)
      settlingRef.current = false
      stage.show(current, color, first)
      return
    }

    settlingRef.current = true
    stage.show(impactsOf(next.lastVolley.darts), flightColor(next.lastVolley.player))
    const timer = setTimeout(() => {
      stage.show([], color)
      stage.handOver(color)
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [scene, ready])

  return (
    <>
      <div ref={sceneRef} className="board3d__scene" aria-hidden="true" />
      <div
        ref={regionRef}
        className="board3d__region"
        role="img"
        aria-label="Cible : cliquez où la fléchette s’est plantée"
      >
        {!ready && <p className="board3d__loading">Le plateau s’allume…</p>}
      </div>
      <p ref={aimRef} className="board3d__aim" hidden />
    </>
  )
}
