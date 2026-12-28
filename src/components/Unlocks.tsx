'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { Badge } from '@/lib/badges'
import { type DartSkin, RARES, skinColor } from '@/lib/dartSkins'
import { fireConfetti, vibrate } from '@/lib/effects'
import type { MedalStage } from '@/lib/medal3d/stage'
import { METALS, medalOf } from '@/lib/medals'
import { clang, crowd, hush, say } from '@/lib/sound'

export interface Honour {
  playerId: string
  name: string
  /** Ses fléchettes, qui donnent la couleur du décor. */
  skin: DartSkin
  badge: Badge
}

/** Le temps de regarder la médaille une fois frappée. */
const HOLD_MS = 4200
/** Certaines voix n'annoncent jamais leur fin : on n'attend pas au-delà. */
const VOICE_MAX_MS = 5000
/** Au-delà, la médaille n'arrivera plus : le texte passe sans elle. */
const STRIKE_MAX_MS = 5000

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Les trophées que la partie vient de débloquer, frappés un par un devant tout
 * le monde. Un clic passe au suivant, puis rend la main.
 */
export function Unlocks({ honours, onDone }: { honours: Honour[]; onDone: () => void }) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<MedalStage | null>(null)
  const [state, setState] = useState<'charge' | 'prete' | 'panne'>('charge')
  const [index, setIndex] = useState(0)
  /** Le dernier trophée frappé : son nom ne sort qu'au choc. */
  const [struck, setStruck] = useState<number | null>(null)
  const latest = useRef({ honours, onDone })
  useEffect(() => {
    latest.current = { honours, onDone }
  })

  useEffect(() => {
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
      stage = createMedalStage({ container, grab: false, onLost: fail })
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

  useEffect(() => {
    if (state === 'charge') return
    let cancelled = false
    const run = async () => {
      const { name, badge } = latest.current.honours[index]
      const look = medalOf(badge)
      const stage = state === 'prete' ? stageRef.current : null
      if (stage) {
        const impact = new Promise<void>((resolve) => {
          stage.strike(look, resolve).catch(() => resolve())
        })
        await Promise.race([impact, wait(STRIKE_MAX_MS)])
      }
      if (cancelled) return
      setStruck(index)
      clang()
      vibrate([90, 40, 60])
      if (METALS[look.metal].rank >= METALS.or.rank) {
        crowd('ovation')
        void fireConfetti('record')
      }
      const speech = say(
        badge.secret
          ? `Trophée secret pour ${name} : ${badge.label} !`
          : `${name} débloque ${badge.label} !`,
      )
      await Promise.all([wait(HOLD_MS), Promise.race([speech, wait(VOICE_MAX_MS)])])
      if (cancelled) return
      if (index + 1 < latest.current.honours.length) setIndex(index + 1)
      else latest.current.onDone()
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [index, state])

  const { name, skin, badge } = honours[index]
  const look = medalOf(badge)
  const prize = RARES.find((rare) => rare.badge === badge.id)
  const last = index + 1 === honours.length
  return (
    <div
      className={`unlock${struck === index ? ' unlock--struck' : ''}`}
      style={
        {
          '--winner': skinColor(skin),
          '--letters': Math.max(8, ...badge.label.split(' ').map((word) => word.length)),
        } as CSSProperties
      }
    >
      <div className="unlock__scene" ref={sceneRef} aria-hidden="true">
        {state === 'panne' && <span className="unlock__flat">{badge.icon}</span>}
      </div>
      {struck === index && (
        <>
          <div className="unlock__flash" key={`flash-${index}`} aria-hidden="true" />
          <div className="unlock__card" key={index} role="status">
            <p className="unlock__kicker">
              {name} <span>{badge.secret ? 'Trophée secret' : 'Trophée débloqué'}</span>
            </p>
            <p className="unlock__name">{badge.label}</p>
            <p className="unlock__desc">
              {badge.description}
              {!badge.secret && <em>{METALS[look.metal].label}</em>}
            </p>
            {prize && <p className="unlock__prize">Fléchettes {prize.label} débloquées</p>}
          </div>
        </>
      )}
      {honours.length > 1 && (
        <p className="unlock__count">
          {index + 1}/{honours.length}
        </p>
      )}
      <button
        type="button"
        className="moment-skip"
        onClick={() => {
          hush()
          if (last) onDone()
          else setIndex(index + 1)
        }}
      >
        {last ? 'Continuer' : 'Trophée suivant'}
      </button>
    </div>
  )
}
