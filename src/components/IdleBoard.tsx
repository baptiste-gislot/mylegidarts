'use client'

import { useEffect, useRef, useState } from 'react'
import type { Stage } from '@/lib/board3d/stage'
import type { Mood } from '@/lib/calendar'
import { type DartSkin, stockSkin } from '@/lib/dartSkins'
import { BOARD_MM, dartAt, type Impact } from '@/lib/realBoard'
import { DARTS_PER_VOLLEY, dartLabel, sessionTotal } from '@/lib/scoring'
import { thock } from '@/lib/sound'

/** Un lancer toutes les trois secondes ; la cible se vide au lancer qui suit une volée. */
const THROW_MS = 3000
/** Après un lancer pour rire, on laisse le temps du suivant avant de reprendre la main. */
const FUN_MS = 6000
/** Le plan serré sur le haut de la cible, où tombent les fléchettes. */
const CLOSE_SHOT = 1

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
 * l'écran d'attente garde son fond uni. Chaque unité de `throws` est un clic :
 * une fléchette lancée pour rire, qui ne compte nulle part. Les volées se
 * succèdent avec les fléchettes des joueurs (`skins`).
 */
export function IdleBoard({
  shot,
  throws,
  mood,
  skins,
}: {
  shot: number
  throws: number
  mood: Mood | null
  skins: DartSkin[]
}) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [state, setState] = useState<'charge' | 'antenne' | 'panne'>('charge')
  /** La volée pour rire en cours ; null quand le plateau joue tout seul. */
  const [fun, setFun] = useState<Impact[] | null>(null)
  const skinsRef = useRef(skins)
  useEffect(() => {
    skinsRef.current = skins
  })
  const throwRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const container = sceneRef.current
    const region = regionRef.current
    if (!container || !region) return
    let cancelled = false
    let stage: Stage | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    const fail = () => {
      clearInterval(timer)
      if (!cancelled) setState('panne')
    }

    /** Quelqu'un lance pour rire. */
    let playing = false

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
        mood,
        onHit: () => playing && thock(),
        onAim: () => {},
        onPick: () => {},
        onLost: fail,
      })
      stageRef.current = stage
      setState('antenne')

      let volley: Impact[] = []
      let turn = 0
      const skin = () => {
        const all = skinsRef.current
        return all[turn % Math.max(1, all.length)] ?? stockSkin(turn)
      }
      const add = () => {
        volley = [...volley, strayDart()].filter((dart) => dart !== null)
      }
      const auto = () => {
        if (playing || volley.length === DARTS_PER_VOLLEY) {
          volley = []
          turn += 1
        } else add()
        if (playing) {
          playing = false
          setFun(null)
          clearInterval(timer)
          timer = setInterval(auto, THROW_MS)
        }
        stage?.show(volley, { skin: skin() })
      }
      timer = setInterval(auto, THROW_MS)
      throwRef.current = () => {
        if (!playing || volley.length === DARTS_PER_VOLLEY) {
          stage?.show([], { skin: skin() })
          volley = []
          turn += 1
        }
        if (!playing) stage?.shot(CLOSE_SHOT)
        playing = true
        add()
        stage?.show(volley, { skin: skin() })
        setFun(volley)
        clearInterval(timer)
        timer = setInterval(auto, FUN_MS)
      }
    }
    void start().catch(fail)

    return () => {
      cancelled = true
      clearInterval(timer)
      stage?.dispose()
      stageRef.current = null
      throwRef.current = null
      setFun(null)
    }
  }, [mood])

  useEffect(() => {
    if (throws > 0) throwRef.current?.()
  }, [throws])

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
      {fun && (
        <p className="attente__fun" key={fun.length}>
          <span>Pour rire</span>
          {fun.length < DARTS_PER_VOLLEY ? fun.map(dartLabel).join('  ') : `${sessionTotal(fun)} !`}
        </p>
      )}
    </>
  )
}
