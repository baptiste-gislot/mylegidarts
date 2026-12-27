import type { Badge } from '@/lib/badges'

interface BadgeGridProps {
  badges: Badge[]
}

export function BadgeGrid({ badges }: BadgeGridProps) {
  return (
    <ul className="badges">
      {badges.map((badge) => {
        const hidden = badge.secret && !badge.earned
        return (
          <li key={badge.id} className={badge.earned ? 'badge' : 'badge badge--locked'}>
            <span className="badge__icon" aria-hidden="true">
              {hidden ? '❔' : badge.icon}
            </span>
            <span className="badge__name">{hidden ? '???' : badge.label}</span>
            <span className="badge__desc">{hidden ? 'Trophée secret' : badge.description}</span>
          </li>
        )
      })}
    </ul>
  )
}
