'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { percentLabel } from '@/lib/collection'
import { type DartSkin, skinColor } from '@/lib/dartSkins'
import { fireConfetti, vibrate } from '@/lib/effects'
import { type BoardId, type Reward, rankLabel, SLOTS } from '@/lib/rewards'
import { crowd, fanfare, hush, say } from '@/lib/sound'
import { useBoardPhotos } from '@/lib/useBoardPhotos'

/** Ce que la collection d'un joueur vient de lui donner. */
export interface Loot {
  playerId: string
  name: string
  /** Ses fléchettes, qui donnent la couleur du décor. */
  skin: DartSkin
  rewards: Reward[]
  percent: number
  /** Le premier passage : tout ce que ses anciens trophées lui valaient. */
  catchUp: boolean
  /** Son rang au mur des légendes, s'il vient d'y entrer. */
  plaque: number | null
}

/** Le temps de lire, un peu plus long quand la liste s'allonge. */
const READ_MS = 4500
const PER_LINE_MS = 700
/** Certaines voix n'annoncent jamais leur fin : on n'attend pas au-delà. */
const VOICE_MAX_MS = 6000

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Les récompenses rangées par pièce de la panoplie, dans l'ordre du choix. */
function byPiece(rewards: Reward[]) {
  const pieces = [...SLOTS.map(({ label }) => label as string), 'Fléchettes']
  return pieces
    .map((piece) => ({ piece, won: rewards.filter(({ slot }) => slot === piece) }))
    .filter(({ won }) => won.length > 0)
}

const boardsOf = (rewards: Reward[]) =>
  rewards.flatMap(({ key }) => (key.startsWith('board:') ? [key.slice(6) as BoardId] : []))

function headline({ rewards, plaque }: Loot): string {
  if (plaque !== null) return 'Légende'
  return rewards.length === 1 ? rewards[0].label : `${rewards.length} récompenses`
}

function speech(loot: Loot): string {
  const { name, rewards, plaque, percent } = loot
  if (plaque !== null) {
    return `${name} a réuni toute la collection, et entre au mur des légendes !`
  }
  if (rewards.length === 1) return `${name} reçoit une récompense : ${rewards[0].label} !`
  return `${name}, ${percent} pour cent de la collection : ${rewards.length} récompenses !`
}

/**
 * Le butin : après les médailles, une carte par joueur avec ce que sa collection
 * lui ouvre. Un clic passe au suivant, puis rend la main.
 */
export function Butin({ loots, onDone }: { loots: Loot[]; onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const latest = useRef({ loots, onDone })
  useEffect(() => {
    latest.current = { loots, onDone }
  })
  const photoOf = useBoardPhotos(loots.flatMap(({ rewards }) => boardsOf(rewards)))

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      const loot = latest.current.loots[index]
      fanfare('record')
      vibrate([60, 40, 60])
      if (loot.plaque !== null) crowd('ovation')
      if (loot.plaque !== null || loot.catchUp) void fireConfetti('record')
      const lines = byPiece(loot.rewards).length
      await Promise.all([
        wait(READ_MS + lines * PER_LINE_MS),
        Promise.race([say(speech(loot)), wait(VOICE_MAX_MS)]),
      ])
      if (cancelled) return
      if (index + 1 < latest.current.loots.length) setIndex(index + 1)
      else latest.current.onDone()
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [index])

  const loot = loots[index]
  const { name, skin, rewards, percent, catchUp, plaque } = loot
  const title = headline(loot)
  const last = index + 1 === loots.length
  const boards = boardsOf(rewards)
  return (
    <div
      className="butin unlock unlock--struck"
      key={index}
      style={
        {
          '--winner': skinColor(skin),
          '--letters': Math.max(8, ...title.split(' ').map((word) => word.length)),
        } as CSSProperties
      }
    >
      {boards.length > 0 && (
        <ul className="butin__boards" data-count={Math.min(boards.length, 5)} aria-hidden="true">
          {boards.slice(0, 5).map((id, i) => {
            const photo = photoOf(id)
            return (
              <li key={id} style={{ '--i': i } as CSSProperties}>
                {/* biome-ignore lint/performance/noImgElement: photo prise sur place, en blob */}
                {photo && <img src={photo} alt="" />}
              </li>
            )
          })}
        </ul>
      )}
      <div className="unlock__card" role="status">
        <p className="unlock__kicker">
          {name}{' '}
          <span>
            {catchUp ? 'Le butin de tes trophées' : `Collection à ${percentLabel(percent)}`}
          </span>
        </p>
        <p className="unlock__name">{title}</p>
        {plaque !== null && (
          <p className="unlock__desc">
            {rankLabel(plaque)} à réunir toute la collection : ton nom reste au mur des légendes.
          </p>
        )}
        <dl className="butin__list">
          {byPiece(rewards).map(({ piece, won }) => (
            <div key={piece}>
              <dt>{piece}</dt>
              <dd>{won.map(({ label }) => label).join(', ')}</dd>
            </div>
          ))}
        </dl>
        <p className="butin__where">À porter depuis ton profil, dans « Sa panoplie ».</p>
      </div>
      {loots.length > 1 && (
        <p className="unlock__count">
          {index + 1}/{loots.length}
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
        {last ? 'Continuer' : 'Joueur suivant'}
      </button>
    </div>
  )
}
