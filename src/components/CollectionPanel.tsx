import type { CSSProperties } from 'react'
import { type Collection, closest, MILESTONES, percentLabel } from '@/lib/collection'
import { REWARDS } from '@/lib/rewards'
import { TrophyProgress } from './TrophyProgress'

/** Trophées à portée montrés en tête de profil. */
const SHOWN = 3

/** Ce que donne un palier : « Entrée Dans la fumée ». */
const giftsOf = (percent: number) =>
  REWARDS.filter(({ by }) => 'percent' in by && by.percent === percent)

/** La collection d'un joueur : son pourcentage, ses paliers, et la suite à portée. */
export function CollectionPanel({ collection }: { collection: Collection }) {
  const { badges, earned, total, bonus, percent } = collection
  const next = closest(badges, SHOWN)
  return (
    <section className="collection">
      <h2 className="section-title">Sa collection</h2>
      <div className="collection__panel">
        <div className="collection__score">
          <p className="collection__percent">
            {percent}
            <span>%</span>
          </p>
          <p className="collection__count">
            {earned} trophées sur {total}
            {bonus > 0 && `, et ${bonus} bonus`}
          </p>
        </div>
        <div className="collection__road">
          <progress
            className="gauge gauge--road"
            value={Math.min(100, percent)}
            max={100}
            aria-label="Avancement de la collection"
          />
          <ol className="collection__steps">
            {MILESTONES.map((step) => {
              const gifts = giftsOf(step)
              return (
                <li
                  key={step}
                  className={percent >= step ? 'milestone milestone--won' : 'milestone'}
                  style={{ '--at': step } as CSSProperties}
                >
                  <span className="milestone__percent">{percentLabel(step)}</span>
                  <span className="milestone__gift">
                    {step === 100
                      ? 'Le mur des légendes, et tout ce qui va avec'
                      : gifts.map(({ slot, label }) => `${slot} ${label.toLowerCase()}`).join(', ')}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
        {next.length > 0 && (
          <div className="collection__next">
            <h3 className="collection__label">À portée</h3>
            <ul>
              {next.map((badge) => (
                <li key={badge.id}>
                  <TrophyProgress badge={badge} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
