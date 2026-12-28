'use client'

import Link from 'next/link'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { historyLinks, SectionNav } from '@/components/SectionNav'
import { SetupNotice } from '@/components/SetupNotice'
import { type LiveMatch, useLiveMatches } from '@/lib/liveMatch'
import { supabase } from '@/lib/supabaseClient'

export default function LivePage() {
  const matches = useLiveMatches()

  if (!supabase) return <SetupNotice />

  const nav = <SectionNav label="Historique" links={historyLinks(matches.length > 0)} />

  if (matches.length === 0) {
    return (
      <div className="stack">
        {nav}
        <div className="empty">
          <p className="empty__title">Aucune partie en cours</p>
          <p>
            Dès que quelqu’un lance une partie dans l’onglet <Link href="/tirer">Jouer</Link>, elle
            apparaîtra ici en direct.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="stack">
      {nav}
      {matches.map((match) => (
        <LiveMatchCard key={match.id} match={match} />
      ))}
    </div>
  )
}

/** Une partie en direct : tout est calculé par le tireur, quel que soit le jeu. */
function LiveMatchCard({ match }: { match: LiveMatch }) {
  return (
    <section className="live-card" aria-live="polite">
      <div className="live-card__head">
        <span className="live-card__status">
          <span className="live-dot" aria-hidden="true" />
          {match.finished ? 'Terminée — en attente d’enregistrement' : `En direct · ${match.round}`}
        </span>
      </div>

      <ul className="live-card__players">
        {match.rows.map(({ id, team, name, nickname, active, detail, score, power }) => (
          <li key={id} className={active ? 'live-row live-row--active' : 'live-row'}>
            {!team && <PlayerAvatar name={name} />}
            <span className="live-row__who">
              <span className="board__name">
                {name}
                {nickname && <em className="board__nickname"> « {nickname} »</em>}
                {active && <em className="live-row__turn"> · {active}</em>}
              </span>
              <span className="board__record">
                {power && (
                  <span
                    title={power.title}
                    className={power.used ? 'live-power live-power--used' : 'live-power'}
                  >
                    {power.emoji}{' '}
                  </span>
                )}
                {detail}
              </span>
            </span>
            <span className="board__points">{score}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
