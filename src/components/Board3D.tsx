'use client'

import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Ceremony, Stage } from '@/lib/board3d/stage'
import { moodOf } from '@/lib/calendar'
import type { Prank } from '@/lib/eggs'
import { playerColor } from '@/lib/playerColors'
import { type Impact, impactOf } from '@/lib/realBoard'
import { isRetro, subscribeRetro } from '@/lib/retro'
import { type Dart, dartLabel, dartValue } from '@/lib/scoring'
import { thock } from '@/lib/sound'

/** Le temps de lire la volée achevée avant de retirer ses fléchettes. */
const SETTLE_MS = 1600
/** Le temps de voir la fléchette se planter avant de la rejouer. */
const REPLAY_DELAY_MS = 700

/** Ce que l'écran de partie peut demander à la réalisation. */
export interface BoardHandle {
  /** Se résout quand le plateau est allumé. */
  whenReady: () => Promise<void>
  /**
   * Rejoue au ralenti la fléchette qui vient d'être lancée. `onImpact` part
   * quand elle touche la cible ; la promesse se résout à la fin, ou quand le
   * ralenti est coupé. Null si rien ne peut être rejoué.
   */
  replay: (onImpact: () => void) => Promise<void> | null
  cut: () => void
  ceremony: (kind: Ceremony | null, color?: string) => void
  /** Le plateau fait des siennes, volée en place, jusqu'à `prank(null)`. */
  prank: (kind: Prank | 'fixe' | null) => void
}

interface Board3DProps {
  ref?: Ref<BoardHandle>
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
export function Board3D({ ref, volley, lastVolley, thrower, onThrow, onFail }: Board3DProps) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const aimRef = useRef<HTMLParagraphElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [ready, setReady] = useState(false)
  const [lit] = useState(() => Promise.withResolvers<void>())
  /** Le ralenti demandé, jusqu'à sa fin. */
  const playbackRef = useRef<{
    over: Promise<void>
    finish: () => void
    onImpact: () => void
    running: boolean
  }>(null)
  /** Un clin d'œil retient la volée achevée sur la cible jusqu'à sa fin. */
  const holdRef = useRef<{ over: Promise<void>; release: () => void }>(null)

  useImperativeHandle(
    ref,
    () => ({
      whenReady: () => lit.promise,
      replay: (onImpact) => {
        const stage = stageRef.current
        if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null
        let finish = () => {}
        const over = new Promise<void>((resolve) => {
          finish = () => {
            playbackRef.current = null
            resolve()
          }
        })
        playbackRef.current = { over, finish, onImpact, running: false }
        setTimeout(() => {
          if (!stage.replay()) finish()
        }, REPLAY_DELAY_MS)
        return over
      },
      cut: () => stageRef.current?.cutReplay(),
      ceremony: (kind, color = '') => stageRef.current?.ceremony(kind, color),
      prank: (kind) => {
        holdRef.current?.release()
        holdRef.current = null
        if (kind !== null) {
          const { promise, resolve } = Promise.withResolvers<void>()
          holdRef.current = { over: promise, release: resolve }
        }
        stageRef.current?.prank(kind === 'fixe' ? null : kind)
      },
    }),
    [lit],
  )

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
        mood: moodOf(new Date()),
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
        onHit: (dart) => {
          // Au premier passage, l'écran de partie fait lui-même le bruit.
          if (!playbackRef.current?.running) return
          thock(dart.sector === 25 && dart.mult === 2 ? 'bull' : 'normal')
          playbackRef.current.onImpact()
        },
        onReplay: (running) => {
          if (!playbackRef.current) return
          if (running) playbackRef.current.running = true
          else playbackRef.current.finish()
        },
        onLost: () => handlers.current.onFail(),
      })
      stage.setRetro(isRetro())
      stageRef.current = stage
      setReady(true)
      lit.resolve()
    }
    void start().catch(() => {
      if (!cancelled) handlers.current.onFail()
    })

    return () => {
      cancelled = true
      stage?.dispose()
      stageRef.current = null
      playbackRef.current?.finish()
      holdRef.current?.release()
      setReady(false)
    }
  }, [lit])

  useEffect(() => subscribeRetro(() => stageRef.current?.setRetro(isRetro())), [])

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
    const color = playerColor(next.thrower)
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
    stage.show(impactsOf(next.lastVolley.darts), playerColor(next.lastVolley.player))
    let cancelled = false
    const timer = setTimeout(async () => {
      await playbackRef.current?.over
      await holdRef.current?.over
      if (cancelled) return
      stage.show([], color)
      stage.handOver(color)
    }, SETTLE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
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
