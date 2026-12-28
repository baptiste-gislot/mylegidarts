import { useMemo } from 'react'
import { closest } from '@/lib/collection'
import { badgesOf, type PlayerRecord } from '@/lib/unlocks'
import { TrophyProgress } from './TrophyProgress'

/** Trophées montrés par joueur. */
const SHOWN = 3

/** En fin de partie : les trophées que chacun a le plus de chances de décrocher bientôt. */
export function NearestTrophies({
  careers,
  nameOf,
}: {
  careers: PlayerRecord[]
  nameOf: (playerId: string) => string
}) {
  const hunts = useMemo(
    () =>
      careers
        .map((record) => ({
          playerId: record.playerId,
          badges: closest(badgesOf(record), SHOWN),
        }))
        .filter(({ badges }) => badges.length > 0),
    [careers],
  )
  if (hunts.length === 0) return null
  return (
    <section>
      <h2 className="section-title">À portée</h2>
      <div className="hunts">
        {hunts.map(({ playerId, badges }) => (
          <div key={playerId} className="hunt">
            <h3 className="hunt__name">{nameOf(playerId)}</h3>
            <ul className="hunt__list">
              {badges.map((badge) => (
                <li key={badge.id}>
                  <TrophyProgress badge={badge} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
