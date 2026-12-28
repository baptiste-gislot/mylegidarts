'use client'

import { useState } from 'react'
import { type Badge, FAMILIES, type Family } from '@/lib/badges'
import { RARES } from '@/lib/dartSkins'

interface BadgeGridProps {
  badges: Badge[]
}

/** La vitrine, une famille à la fois : les trophées gagnés sous les projecteurs, les autres en réserve. */
export function BadgeGrid({ badges }: BadgeGridProps) {
  const [family, setFamily] = useState<Family>(FAMILIES[0].id)
  const shelf = badges.filter((badge) => badge.family === family)
  const earned = shelf.filter((badge) => badge.earned)
  const missing = shelf.filter((badge) => !badge.earned)
  return (
    <div className="vitrine">
      <div className="chips vitrine__families">
        {FAMILIES.map(({ id, label }) => {
          const members = badges.filter((badge) => badge.family === id)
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
                {members.filter((badge) => badge.earned).length}/{members.length}
              </span>
            </button>
          )
        })}
      </div>
      {earned.length > 0 ? (
        <ul className="vitrine__shelf">
          {earned.map((badge) => {
            const prize = RARES.find((rare) => rare.badge === badge.id)
            return (
              <li key={badge.id} className="trophy">
                <span className="trophy__icon" aria-hidden="true">
                  {badge.icon}
                </span>
                <span className="trophy__plinth">
                  <span className="trophy__name">{badge.label}</span>
                  <span className="trophy__desc">{badge.description}</span>
                  {prize && <span className="trophy__prize">Fléchettes {prize.label}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="vitrine__empty">Rien sur cette étagère pour l’instant.</p>
      )}
      {missing.length > 0 && (
        <ul className="vitrine__reserve" aria-label="Trophées à gagner">
          {missing.map((badge) => (
            <li key={badge.id} className="reserve">
              <span className="reserve__icon" aria-hidden="true">
                {badge.secret ? '❔' : badge.icon}
              </span>
              <span>
                <span className="reserve__name">{badge.secret ? '???' : badge.label}</span>
                <span className="reserve__desc">
                  {badge.secret ? 'Trophée secret' : badge.description}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
