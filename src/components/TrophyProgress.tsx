import type { Badge } from '@/lib/badges'
import { prizeOf } from '@/lib/rewards'

/** Un trophée à gagner : ce qu'il demande, où l'on en est, et ce qu'il débloque. */
export function TrophyProgress({ badge }: { badge: Badge }) {
  const prize = prizeOf(badge.id)
  return (
    <div className="pursuit">
      <p className="pursuit__head">
        <span className="pursuit__name">{badge.label}</span>
        <ProgressCount badge={badge} />
      </p>
      <ProgressBar badge={badge} />
      <p className="pursuit__desc">
        {badge.description}
        {prize && <span className="pursuit__prize">Débloque {prize}</span>}
      </p>
    </div>
  )
}

/** « 87/100 », ou rien pour un trophée qui se joue en une fois. */
export function ProgressCount({ badge: { progress } }: { badge: Badge }) {
  if (!progress) return null
  return (
    <span
      className="pursuit__count"
      title={progress.adds ? undefined : 'Son meilleur essai jusqu’ici'}
    >
      {progress.now}
      <span>/{progress.target}</span>
    </span>
  )
}

export function ProgressBar({ badge: { label, progress } }: { badge: Badge }) {
  if (!progress) return null
  return (
    <progress
      className="gauge"
      value={progress.now}
      max={progress.target}
      aria-label={`Avancement de ${label}`}
    />
  )
}
