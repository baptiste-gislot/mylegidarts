'use client'

import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react'
import { skinColor } from '@/lib/dartSkins'
import { fireConfetti, vibrate } from '@/lib/effects'
import { crowd, fanfare, hush, playSignature, say, soundsEnabled } from '@/lib/sound'
import type { RecapLine, Verdict } from '@/lib/verdict'
import type { BoardHandle } from './Board3D'

/** Le temps de voir la dernière fléchette se planter. */
const BREATH_MS = 900
/** Les lames couvrent l'écran : la caméra peut changer de plan derrière. */
const WIPE_MS = 380
/** Durée du sacre ; il attend aussi la fin du thème du vainqueur, écourté. */
const SACRE_MS = 5000
const THEME_MS = 4000
/** Certaines voix n'annoncent jamais leur fin : on n'attend pas au-delà. */
const VOICE_MAX_MS = 4000
const PIQUE_MS = 3600

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const peopleOf = (lines: RecapLine[]) => lines.flatMap((line) => line.people)

interface SacreProps {
  verdict: Verdict
  /** Le jeu, au-dessus du nom. */
  game: string
  /** Ce que dit l'annonceur du vainqueur. */
  call: string
  /** Thème musical du vainqueur. */
  signature: string | null
  /** La réplique réservée au dernier. */
  pique: string | null
  /** Le plateau 3D, quand il y en a un, sert de décor. */
  board: RefObject<BoardHandle | null>
  onDone: () => void
}

/**
 * La fin de partie façon retransmission : le vainqueur dans sa couleur, puis
 * un court plan sur le dernier. Un clic mène droit au résultat.
 */
export function Sacre({ verdict, game, call, signature, pique, board, onDone }: SacreProps) {
  const [phase, setPhase] = useState<'souffle' | 'sacre' | 'pique'>('souffle')
  const [flat, setFlat] = useState(false)
  const latest = useRef({ verdict, call, signature, pique, board, onDone })
  useEffect(() => {
    latest.current = { verdict, call, signature, pique, board, onDone }
  })

  useEffect(() => {
    let cancelled = false
    const stage = latest.current.board
    const run = async () => {
      await wait(BREATH_MS)
      if (cancelled) return
      const { verdict, call, signature, pique } = latest.current
      setFlat(stage.current === null)
      setPhase('sacre')
      crowd('ovation')
      fanfare('record')
      vibrate([80, 60, 80])
      const floor = wait(SACRE_MS)
      await wait(WIPE_MS)
      if (cancelled) return
      const { skin, gear } = verdict.winners[0]
      stage.current?.ceremony('sacre', { skin, board: gear.board, style: gear.crown })
      void fireConfetti('record')
      if (soundsEnabled()) {
        await Promise.race([say(call), wait(VOICE_MAX_MS)])
        if (cancelled) return
        if (signature && soundsEnabled()) await playSignature(signature, THEME_MS)
      }
      await floor
      if (cancelled) return
      if (verdict.last.length > 0) {
        setPhase('pique')
        stage.current?.ceremony('pique', { skin: verdict.last[0].skin })
        hush()
        const people = peopleOf(verdict.last)
        const verdictLine = `${people.join(' et ')}, dernier${people.length > 1 ? 's' : ''}.`
        void say([verdictLine, pique].filter(Boolean).join(' '))
        await wait(PIQUE_MS)
        if (cancelled) return
      }
      latest.current.onDone()
    }
    void run()
    return () => {
      cancelled = true
      stage.current?.ceremony(null)
    }
  }, [])

  if (phase === 'souffle') return <div className="sacre" />

  const lines = phase === 'sacre' ? verdict.winners : verdict.last
  const people = peopleOf(lines)
  const names = people.join(' & ')
  const plural = people.length > 1 ? 's' : ''
  const title =
    phase === 'pique'
      ? lines.length > 1
        ? 'Derniers ex æquo'
        : `Dernier${plural}`
      : lines.length > 1
        ? 'Égalité'
        : `Vainqueur${plural}`
  return (
    <div
      className={`sacre sacre--${phase}${flat ? ' sacre--flat' : ''}`}
      data-style={lines[0].gear.crown ?? undefined}
      style={
        {
          '--winner': skinColor(lines[0].skin),
          '--letters': Math.max(6, names.length),
        } as CSSProperties
      }
    >
      <div className="sacre__card" key={phase} role="status">
        <p className="sacre__title">
          {title} <span>{game}</span>
        </p>
        <p className="sacre__name">{names}</p>
        <p className="sacre__score">
          {lines[0].score}
          {phase === 'sacre' && lines.some((line) => line.record) && <em>Nouveau record</em>}
        </p>
        {phase === 'pique' && pique && <p className="sacre__pique">« {pique} »</p>}
      </div>
      {phase === 'sacre' && (
        <div className="sacre__blades" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </div>
      )}
      <button
        type="button"
        className="moment-skip"
        onClick={() => {
          hush()
          onDone()
        }}
      >
        Voir le résultat
      </button>
    </div>
  )
}
