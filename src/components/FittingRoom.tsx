'use client'

import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Stage } from '@/lib/board3d/stage'
import { type DartSkin, stockSkin } from '@/lib/dartSkins'
import type { Impact } from '@/lib/realBoard'
import type { Gear } from '@/lib/rewards'
import { DARTS_PER_VOLLEY } from '@/lib/scoring'
import { thock } from '@/lib/sound'

/** Ce qu'on peut essayer : la pièce qui vient de changer. */
export interface FittingRoomHandle {
  /** La salle passe à la cible choisie. */
  board: () => void
  /** Une fléchette se plante, avec l'effet choisi. */
  impact: () => void
  /** L'entrée ou le sacre choisi se joue une fois. */
  ceremony: (kind: 'entree' | 'sacre') => void
}

const CEREMONY_MS = { entree: 4200, sacre: 5000 }
/** Trois impacts groupés sur le triple 20, là où l'on regarde. */
const DEMO: Impact[] = [
  { sector: 20, mult: 3, x: -6, y: 104 },
  { sector: 20, mult: 3, x: 9, y: 102 },
  { sector: 20, mult: 1, x: 1, y: 86 },
]

/**
 * La cabine d'essayage : le vrai plateau, en petit, avec la panoplie choisie.
 * Un clic y plante une fléchette. Elle ne tourne que visible à l'écran.
 */
export function FittingRoom({
  ref,
  skin = stockSkin(0),
  gear,
  onLost,
}: {
  ref?: Ref<FittingRoomHandle>
  skin?: DartSkin
  gear: Gear
  onLost: () => void
}) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const volleyRef = useRef<Impact[]>([])
  const curtainRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [state, setState] = useState<'charge' | 'prete' | 'scene'>('charge')
  const latest = useRef({ skin, gear, onLost })
  useEffect(() => {
    latest.current = { skin, gear, onLost }
  })

  /** Rend la salle à la cible si une entrée ou un sacre s'y joue encore. */
  function endCeremony() {
    clearTimeout(curtainRef.current)
    stageRef.current?.ceremony(null)
    setState('prete')
  }

  function throwDart(impact: Impact) {
    const { skin, gear } = latest.current
    const thrown = { skin, impact: gear.impact }
    if (volleyRef.current.length === DARTS_PER_VOLLEY) {
      stageRef.current?.show([], thrown)
      volleyRef.current = []
    }
    volleyRef.current = [...volleyRef.current, impact]
    stageRef.current?.show(volleyRef.current, thrown)
  }
  const throwRef = useRef(throwDart)
  useEffect(() => {
    throwRef.current = throwDart
  })

  useImperativeHandle(ref, () => ({
    board: async () => {
      const stage = stageRef.current
      if (!stage) return
      endCeremony()
      const { skin, gear } = latest.current
      await stage.prepare([gear])
      if (stageRef.current !== stage) return
      stage.handOver({ skin, board: gear.board, impact: gear.impact })
    },
    impact: async () => {
      const stage = stageRef.current
      if (!stage) return
      endCeremony()
      await stage.prepare([{ impact: latest.current.gear.impact }])
      if (stageRef.current !== stage) return
      throwDart(DEMO[volleyRef.current.length % DEMO.length])
    },
    ceremony: async (kind) => {
      const stage = stageRef.current
      if (!stage) return
      const { skin, gear } = latest.current
      const style = kind === 'entree' ? gear.entrance : gear.crown
      await stage.prepare([{ entrance: gear.entrance, crown: gear.crown }])
      if (stageRef.current !== stage) return
      volleyRef.current = []
      stage.show([], { skin })
      stage.ceremony(kind, { skin, style })
      setState('scene')
      clearTimeout(curtainRef.current)
      curtainRef.current = setTimeout(endCeremony, CEREMONY_MS[kind])
    },
  }))

  useEffect(() => {
    const container = sceneRef.current
    if (!container) return
    let cancelled = false
    let stage: Stage | null = null
    const fail = () => {
      if (!cancelled) latest.current.onLost()
    }
    const start = async () => {
      const [{ createStage }] = await Promise.all([
        import('@/lib/board3d/stage'),
        document.fonts.ready,
      ])
      if (cancelled) return
      stage = createStage({
        container,
        region: container,
        adaptive: true,
        onAim: () => {},
        onPick: (impact) => throwRef.current(impact),
        onHit: () => thock(),
        onLost: fail,
      })
      const { gear } = latest.current
      await stage.prepare([gear])
      if (cancelled) return
      stage.dress(gear.board)
      stageRef.current = stage
      setState('prete')
    }
    void start().catch(fail)
    const watcher = new IntersectionObserver(([entry]) => stage?.pause(!entry.isIntersecting))
    watcher.observe(container)
    return () => {
      cancelled = true
      watcher.disconnect()
      clearTimeout(curtainRef.current)
      stage?.dispose()
      stageRef.current = null
    }
  }, [])

  return (
    <div
      ref={sceneRef}
      className="fitting"
      data-state={state}
      role="img"
      aria-label="Aperçu de sa panoplie : cliquez pour planter une fléchette"
    />
  )
}
