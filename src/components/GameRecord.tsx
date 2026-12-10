'use client'

import { gameBreakdown } from '@/lib/gameBreakdown'
import { usePlayerGames } from '@/lib/useSessions'

/** Le bilan d'un joueur jeu par jeu : parties, victoires et taux de réussite. */
export function GameRecord({ playerId }: { playerId: string }) {
  const rows = usePlayerGames(playerId)
  if (rows === null) return null
  const lines = gameBreakdown(rows, playerId)
  if (lines.length === 0) return null

  return (
    <section>
      <h2 className="section-title">Par jeu</h2>
      <ul className="duels">
        {lines.map((line) => {
          const rate = line.contested > 0 ? Math.round((line.wins / line.contested) * 100) : null
          const solo = line.played - line.contested
          return (
            <li key={line.key} className="duels__row game-record">
              <span className="duels__who">
                <span className="board__name">{line.label}</span>
                <span className="board__record">
                  {line.played} partie{line.played > 1 ? 's' : ''}
                  {solo > 0 && ` · ${solo} en solo`}
                  {line.contested > 0 &&
                    ` · ${line.wins} V${line.draws > 0 ? ` · ${line.draws} N` : ''} · ${line.losses} D`}
                </span>
                {rate !== null && (
                  <span className="game-record__track" aria-hidden="true">
                    <span className="game-record__fill" style={{ width: `${rate}%` }} />
                  </span>
                )}
              </span>
              <span
                className={
                  rate !== null && rate >= 50 ? 'duels__score duels__score--up' : 'duels__score'
                }
                title={rate !== null ? 'Part des parties à plusieurs gagnées' : undefined}
              >
                {rate !== null ? `${rate} %` : '—'}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
