'use client'

import { useEffect, useRef, useState } from 'react'
import type { Stage } from '@/lib/board3d/stage'
import { playerColor } from '@/lib/playerColors'
import { BOARD_MM, dartAt, type Impact } from '@/lib/realBoard'
import { DARTS_PER_VOLLEY } from '@/lib/scoring'

/** Un lancer toutes les trois secondes ; la cible se vide au lancer qui suit une volée. */
const THROW_MS = 3000

/** Un lancer honnête : il vise le triple 20 et s'éparpille autour. */
function strayDart(): Impact | null {
  const spread = () => (Math.random() + Math.random() - 1) * 34
  const x = Math.round(spread())
  const y = Math.round((BOARD_MM.tripleIn + BOARD_MM.tripleOut) / 2 + spread())
  const dart = dartAt(x, y)
  return dart && { ...dart, x, y }
}

/**
 * Le décor de l'écran d'attente : le plateau 3D, où des fléchettes se plantent
 * toutes seules. `shot` change de plan. Sans 3D, il n'affiche rien et
 * l'écran d'attente garde son fond uni.
 */
export function IdleBoard({ shot }: { shot: number }) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [state, setState] = useState<'charge' | 'antenne' | 'panne'>('charge')

  useEffect(() => {
    const container = sceneRef.current
    const region = regionRef.current
    if (!container || !region) return
    let cancelled = false
    let stage: Stage | null = null
    let throws: ReturnType<typeof setInterval> | undefined
    const fail = () => {
      clearInterval(throws)
      if (!cancelled) setState('panne')
    }

    const start = async () => {
      const [{ createStage }] = await Promise.all([
        import('@/lib/board3d/stage'),
        document.fonts.ready,
      ])
      if (cancelled) return
      stage = createStage({
        container,
        region,
        adaptive: true,
        ambient: true,
        onAim: () => {},
        onPick: () => {},
        onLost: fail,
      })
      stageRef.current = stage
      setState('antenne')

      let volley: Impact[] = []
      let turn = 0
      throws = setInterval(() => {
        if (volley.length === DARTS_PER_VOLLEY) {
          volley = []
          turn += 1
        } else volley = [...volley, strayDart()].filter((dart) => dart !== null)
        stage?.show(volley, playerColor(turn))
      }, THROW_MS)
    }
    void start().catch(fail)

    return () => {
      cancelled = true
      clearInterval(throws)
      stage?.dispose()
      stageRef.current = null
    }
  }, [])

  useEffect(() => {
    if (state === 'antenne') stageRef.current?.shot(shot)
  }, [shot, state])

  if (state === 'panne') return null
  return (
    <>
      <div
        ref={sceneRef}
        className={state === 'antenne' ? 'attente__scene attente__scene--on' : 'attente__scene'}
        aria-hidden="true"
      />
      <div ref={regionRef} className="attente__region" aria-hidden="true" />
    </>
  )
}
