'use client'

import { type CSSProperties, type RefObject, useEffect, useRef } from 'react'
import type { Egg } from '@/lib/eggs'
import { say, tune } from '@/lib/sound'
import type { BoardHandle } from './Board3D'

/** Le temps de voir la troisième fléchette se planter. */
const EGG_DELAY_MS = 500
/** Quatre secondes en tout, au plus, avant de rendre la partie. */
const EGG_MS = 4000

const SPRITES = { traverse: 6, pluie: 16, monte: 9 } as const

interface EggCardProps {
  egg: Egg
  name: string
  /** Le plateau 3D, quand il y en a un, fait sa part. */
  board: RefObject<BoardHandle | null>
  /** La fin du clin d'œil, avec la réplique que l'annonceur finit peut-être de dire. */
  onDone: (speech: Promise<void> | null) => void
  /** Un clic n'importe où. */
  onSkip: () => void
}

/** Un clin d'œil caché : l'habillage de la chaîne dérape, puis tout rentre dans l'ordre. */
export function EggCard({ egg, name, board, onDone, onSkip }: EggCardProps) {
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })

  useEffect(() => {
    const stage = board.current
    let speech: Promise<void> | null = null
    stage?.prank('fixe')
    const start = setTimeout(() => {
      if (egg.prank) stage?.prank(egg.prank)
      if (egg.sound) tune(egg.sound)
      speech = say(egg.line)
    }, EGG_DELAY_MS)
    const end = setTimeout(() => doneRef.current(speech), EGG_MS)
    return () => {
      clearTimeout(start)
      clearTimeout(end)
      stage?.prank(null)
    }
  }, [egg, board])

  return (
    <div
      className={`egg egg--${egg.look ?? 'rebond'}`}
      style={{ '--egg-delay': `${EGG_DELAY_MS}ms` } as CSSProperties}
    >
      {egg.sprites && <Sprites {...egg.sprites} />}
      <div className="egg__card" role="status">
        <p className="egg__kicker">
          {egg.kicker} <span>{name}</span>
        </p>
        <p className="egg__title" data-text={egg.title}>
          {egg.title}
        </p>
        <p className="egg__line">{egg.line}</p>
      </div>
      <button type="button" className="moment-skip" onClick={onSkip}>
        Reprendre la partie
      </button>
    </div>
  )
}

function Sprites({ glyphs, motion }: NonNullable<Egg['sprites']>) {
  return (
    <div className={`egg__sprites egg__sprites--${motion}`} aria-hidden="true">
      {Array.from({ length: SPRITES[motion] }, (_, i) => {
        // Le nombre d'or répartit les lancers sans paquets, et toujours pareil.
        const spread = (i * 0.618 + 0.1) % 1
        const depth = (i * 0.414 + 0.3) % 1
        return (
          <span
            key={i}
            style={
              {
                '--spread': spread,
                '--late': `${Math.round((i / SPRITES[motion]) * 900)}ms`,
                '--size': `${(3 + depth * 4).toFixed(2)}rem`,
                '--turn': `${Math.round((depth - 0.5) * 320)}deg`,
              } as CSSProperties
            }
          >
            {glyphs[i % glyphs.length]}
          </span>
        )
      })}
    </div>
  )
}
