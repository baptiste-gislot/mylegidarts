import type { Badge } from '@/lib/badges'
import { RARES } from '@/lib/dartSkins'

interface BadgeGridProps {
  badges: Badge[]
}

/** La vitrine : les trophées gagnés sous les projecteurs, les autres en réserve. */
export function BadgeGrid({ badges }: BadgeGridProps) {
  const earned = badges.filter((badge) => badge.earned)
  const missing = badges.filter((badge) => !badge.earned)
  return (
    <div className="vitrine">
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
        <p className="vitrine__empty">La vitrine attend son premier trophée.</p>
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
