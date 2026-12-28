'use client'

import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react'
import { type DartSkin, skinColor } from '@/lib/dartSkins'
import type { PlayerFigure } from '@/lib/playerFigures'
import type { Gear } from '@/lib/rewards'
import type { BoardHandle } from './Board3D'

/** Durée de l'entrée : la caméra finit de face au moment où l'écran de partie revient. */
const ENTRANCE_MS = 4200
/** Au tout premier tour, le plateau peut encore être en train de s'allumer. */
const BOARD_MAX_MS = 1500

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface EntreeProps {
  name: string
  nickname: string | null
  /** Le titre qu'il porte, sous son nom. */
  title: string | null
  /** Ses fléchettes, qui donnent la couleur. */
  skin: DartSkin
  /** Sa cible et son entrée, si sa collection les lui a données. */
  gear: Gear
  game: string
  figures: PlayerFigure[]
  /** C'est son anniversaire. */
  birthday?: boolean
  /** Le plateau 3D, quand il y en a un, sert de décor. */
  board: RefObject<BoardHandle | null>
  onDone: () => void
  /** Un clic n'importe où. */
  onSkip: () => void
}

/**
 * L'entrée en scène d'un joueur, à son premier tour : la salle s'éteint, la
 * caméra traverse le public jusqu'à la cible, qui s'allume pour lui.
 */
export function Entree({
  name,
  nickname,
  title,
  skin,
  gear,
  game,
  figures,
  birthday,
  board,
  onDone,
  onSkip,
}: EntreeProps) {
  const [phase, setPhase] = useState<'noir' | 'scene' | 'fond'>('noir')
  const latest = useRef({ onDone, skin, gear })
  useEffect(() => {
    latest.current = { onDone, skin, gear }
  })

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      const ready = board.current?.whenReady().then(() => true) ?? false
      const live = await Promise.race([ready, wait(BOARD_MAX_MS).then(() => false)])
      if (cancelled) return
      if (live) {
        const { skin, gear } = latest.current
        board.current?.ceremony('entree', { skin, board: gear.board, style: gear.entrance })
      }
      setPhase(live ? 'scene' : 'fond')
      await wait(ENTRANCE_MS)
      if (!cancelled) latest.current.onDone()
    }
    void run()
    return () => {
      cancelled = true
      board.current?.ceremony(null)
    }
  }, [board])

  return (
    <div
      className={`entree entree--${phase}`}
      data-style={gear.entrance ?? undefined}
      style={
        {
          '--player': skinColor(skin),
          '--letters': Math.max(5, name.length),
        } as CSSProperties
      }
    >
      {phase !== 'noir' && (
        <div className="entree__card" role="status">
          <p className="entree__title">
            {birthday ? 'Joyeux anniversaire' : 'Entrée en piste'} <span>{game}</span>
          </p>
          <p className="entree__name">{name}</p>
          {title && <p className="entree__honour">{title}</p>}
          {nickname && <p className="entree__nick">« {nickname} »</p>}
          {figures.length > 0 ? (
            <dl className="entree__figures">
              {figures.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="entree__debut">Pas encore de défi à son actif</p>
          )}
        </div>
      )}
      <button type="button" className="moment-skip" onClick={onSkip}>
        Passer l’entrée
      </button>
    </div>
  )
}
