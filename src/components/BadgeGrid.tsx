'use client'

import { useState } from 'react'
import { type Badge, FAMILIES, type Family, isShelfDone } from '@/lib/badges'
import { type MedalLook, medalOf } from '@/lib/medals'
import { prizeOf, rewardOfShelf } from '@/lib/rewards'
import { useMedalPhotos } from '@/lib/useMedalPhotos'
import { Clue } from './Clue'
import { MedalViewer } from './MedalViewer'
import { ProgressBar, ProgressCount } from './TrophyProgress'

interface BadgeGridProps {
  badges: Badge[]
}

/**
 * La vitrine, une famille à la fois : les médailles gagnées sous les
 * projecteurs, les autres en réserve. Un clic en prend une en main.
 */
export function BadgeGrid({ badges }: BadgeGridProps) {
  const [family, setFamily] = useState<Family>(FAMILIES[0].id)
  const [held, setHeld] = useState<number | null>(null)
  const members = badges.filter((badge) => badge.family === family)
  const earned = members.filter((badge) => badge.earned)
  const missing = members.filter((badge) => !badge.earned)
  const shelf = [...earned, ...missing]
  const photoOf = useMedalPhotos(shelf.map(medalOf))
  const board = rewardOfShelf(family)
  const complete = isShelfDone(badges, family)
  return (
    <div className="vitrine">
      <div className="chips vitrine__families">
        {FAMILIES.map(({ id, label }) => {
          const all = badges.filter((badge) => badge.family === id)
          return (
            <button
              key={id}
              type="button"
              className={id === family ? 'chip chip--on' : 'chip'}
              aria-pressed={id === family}
              onClick={() => setFamily(id)}
            >
              {label}{' '}
              <span className="vitrine__count">
                {all.filter((badge) => badge.earned).length}/{all.length}
              </span>
            </button>
          )
        })}
      </div>
      {board && (
        <p className={complete ? 'vitrine__board vitrine__board--won' : 'vitrine__board'}>
          {complete ? 'Étagère complète, cible gagnée' : 'Étagère à compléter pour la cible'}{' '}
          <strong>{board.label}</strong>
        </p>
      )}
      {earned.length > 0 ? (
        <ul className="vitrine__shelf">
          {earned.map((badge, i) => {
            const look = medalOf(badge)
            const prize = prizeOf(badge.id)
            return (
              <li key={badge.id}>
                <button type="button" className="trophy" onClick={() => setHeld(i)}>
                  <MedalPhoto look={look} src={photoOf(look)} className="trophy__medal" />
                  <span className="trophy__plinth">
                    <span className="trophy__name">{badge.label}</span>
                    <span className="trophy__desc">{badge.description}</span>
                    {prize && <span className="trophy__prize">A débloqué {prize}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="vitrine__empty">Rien sur cette étagère pour l’instant.</p>
      )}
      {missing.length > 0 && (
        <ul className="vitrine__reserve" aria-label="Trophées à gagner">
          {missing.map((badge, i) => {
            const look = medalOf(badge)
            const prize = badge.secret ? null : prizeOf(badge.id)
            return (
              <li key={badge.id}>
                <button
                  type="button"
                  className="reserve"
                  onClick={() => setHeld(earned.length + i)}
                >
                  <MedalPhoto look={look} src={photoOf(look)} className="reserve__medal" />
                  <span className="reserve__text">
                    <span className="reserve__name">
                      {look.label} <ProgressCount badge={badge} />
                    </span>
                    <ProgressBar badge={badge} />
                    <span className="reserve__desc">{look.description}</span>
                    <Clue badge={badge} className="reserve__clue" />
                    {prize && <span className="reserve__prize">Débloque {prize}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {held !== null && shelf[held] && (
        <MedalViewer shelf={shelf} index={held} onPick={setHeld} onClose={() => setHeld(null)} />
      )}
    </div>
  )
}

/** La photo de la médaille ; l'icône à plat en attendant, ou sans 3D. */
function MedalPhoto({
  look,
  src,
  className,
}: {
  look: MedalLook
  src: string | undefined
  className: string
}) {
  return (
    <span className={className} aria-hidden="true">
      {/* biome-ignore lint/performance/noImgElement: image fabriquée dans la page, rien à optimiser */}
      {src ? <img src={src} alt="" draggable={false} /> : <span>{look.icon}</span>}
    </span>
  )
}
