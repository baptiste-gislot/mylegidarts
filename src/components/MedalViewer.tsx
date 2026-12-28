'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { Badge } from '@/lib/badges'
import type { MedalStage } from '@/lib/medal3d/stage'
import { METALS, medalOf } from '@/lib/medals'
import { prizeOf } from '@/lib/rewards'
import { Clue } from './Clue'
import { ProgressBar, ProgressCount } from './TrophyProgress'

interface MedalViewerProps {
  /** Les trophées de l'étagère, dans l'ordre où on les feuillette. */
  shelf: Badge[]
  index: number
  onPick: (index: number) => void
  onClose: () => void
}

/** Une médaille prise en main : on la fait tourner sur 360°, son dos est gravé. */
export function MedalViewer({ shelf, index, onPick, onClose }: MedalViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<MedalStage | null>(null)
  const [state, setState] = useState<'charge' | 'prete' | 'panne'>('charge')
  const [closing, setClosing] = useState(false)
  const badge = shelf[index]
  const look = medalOf(badge)
  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })

  useEffect(() => {
    dialogRef.current?.showModal()
    const container = sceneRef.current
    if (!container) return
    let cancelled = false
    let stage: MedalStage | null = null
    const fail = () => {
      if (!cancelled) setState('panne')
    }
    const start = async () => {
      const { createMedalStage } = await import('@/lib/medal3d/stage')
      if (cancelled) return
      stage = createMedalStage({ container, grab: true, onLost: fail })
      stageRef.current = stage
      setState('prete')
    }
    void start().catch(fail)
    return () => {
      cancelled = true
      stage?.dispose()
      stageRef.current = null
    }
  }, [])

  const { key } = look
  useEffect(() => {
    // `key` : une autre médaille, donc une autre à fabriquer.
    if (state === 'prete' && key) {
      stageRef.current?.show(lookRef.current).catch(() => setState('panne'))
    }
  }, [state, key])

  function close() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose()
    else setClosing(true)
  }

  const turn = (step: number) => onPick((index + step + shelf.length) % shelf.length)
  const prize = prizeOf(badge.id)
  const hidden = badge.secret && !badge.earned
  return (
    <dialog
      ref={dialogRef}
      className={closing ? 'medal medal--closing' : 'medal'}
      aria-labelledby="medal-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        const [x, y] =
          { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ??
          []
        if (x === undefined || y === undefined) return
        e.preventDefault()
        stageRef.current?.nudge(x, y)
      }}
      onAnimationEnd={(e) => {
        if (closing && e.animationName === 'medal-out') onClose()
      }}
    >
      <div className={`medal__room medal__room--${badge.earned ? look.metal : 'flan'}`}>
        <div
          ref={sceneRef}
          className="medal__scene"
          role="img"
          aria-label={`Médaille « ${look.label} » en 3D`}
        >
          {state === 'panne' && <span className="medal__flat">{look.icon}</span>}
        </div>
        <div className="medal__card">
          <p className="medal__kicker">
            {badge.earned ? METALS[look.metal].label : 'À gagner'} <span>{look.shelf}</span>
          </p>
          <h2
            id="medal-title"
            className="medal__name"
            style={{ '--letters': Math.max(9, look.label.length) } as CSSProperties}
          >
            {look.label}
          </h2>
          <p className="medal__desc" aria-live="polite">
            {look.description}
          </p>
          <Clue badge={badge} className="medal__clue" />
          {badge.progress && (
            <div className="medal__progress">
              <ProgressCount badge={badge} />
              <ProgressBar badge={badge} />
            </div>
          )}
          {prize && !hidden && (
            <p className="medal__prize">
              {badge.earned ? 'A débloqué' : 'Débloque'} {prize}
            </p>
          )}
          {state !== 'panne' && (
            <p className="medal__hint">Glisse pour la faire tourner, son dos est gravé.</p>
          )}
          <div className="medal__actions">
            {shelf.length > 1 && (
              <>
                <button
                  type="button"
                  className="button-secondary"
                  aria-label="Trophée précédent"
                  onClick={() => turn(-1)}
                >
                  ‹
                </button>
                <span className="medal__count">
                  {index + 1}/{shelf.length}
                </span>
                <button
                  type="button"
                  className="button-secondary"
                  aria-label="Trophée suivant"
                  onClick={() => turn(1)}
                >
                  ›
                </button>
              </>
            )}
            <button type="button" className="button-secondary medal__close" onClick={close}>
              Fermer
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
