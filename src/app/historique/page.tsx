'use client'

import Link from 'next/link'
import { historyLinks, SectionNav } from '@/components/SectionNav'
import { SetupNotice } from '@/components/SetupNotice'
import { SIDE_LABEL } from '@/lib/fletanque'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { useLiveMatches } from '@/lib/liveMatch'
import { groupByMatch } from '@/lib/matches'
import { matchSheet } from '@/lib/matchOutcome'
import { useSessionHistory } from '@/lib/useSessions'

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export default function HistoriquePage() {
  const { players, configured } = useLeagueContext()
  const { rows, hasMore, error, loadMore } = useSessionHistory()
  const liveMatches = useLiveMatches()

  if (!configured) return <SetupNotice />
  if (error) return <p className="notice notice--error">Erreur : {error}</p>
  if (rows === null) return <p className="empty">Chargement de l’historique…</p>

  if (rows.length === 0) {
    return (
      <div className="empty">
        <p className="empty__title">Aucune partie pour l’instant</p>
        <p>Chaque partie enregistrée apparaîtra ici, de la plus récente à la plus ancienne.</p>
      </div>
    )
  }

  const nameById = new Map(players.map((p) => [p.id, p.name]))
  let groups = groupByMatch(rows)
  // La fenêtre paginée peut couper la dernière partie en deux : on la
  // masque tant qu'il reste des sessions à charger (elle reviendra complète).
  if (hasMore && groups.length > 1) groups = groups.slice(0, -1)

  return (
    <div className="stack">
      <SectionNav label="Historique" links={historyLinks(liveMatches.length > 0)} />

      <ul className="history">
        {groups.map((group) => {
          const total180 = group.sessions.reduce((sum, s) => sum + s.count_180, 0)
          const { game, sides, tied } = matchSheet(group.sessions)
          const isFletanque = group.sessions[0]?.fletanque != null
          const withPowers = group.sessions[0]?.powers != null
          return (
            <li key={group.id}>
              <Link href={`/partie/${group.id}`} className="match-card">
                <div className="match-card__head">
                  <span className="match-card__type">
                    {isFletanque && '🍹 '}
                    {game}
                    {withPowers && ' · 🃏 Pouvoirs'}
                    {isFletanque
                      ? ' · 2 contre 2'
                      : group.sessions.length > 1
                        ? ` · à ${group.sessions.length}`
                        : ' · solo'}
                    {tied.length > 0 && ' · égalité'}
                    {total180 > 0 && <em className="board__180"> · {total180}× 180</em>}
                  </span>
                  <time className="history__date">{dateFormat.format(new Date(group.date))}</time>
                </div>
                <ul className="match-card__lines">
                  {sides.map((side) => (
                    <li key={side.sessions[0].id} className="match-card__line">
                      <span
                        className={
                          side.won
                            ? 'match-card__player match-card__player--winner'
                            : 'match-card__player'
                        }
                      >
                        {side.won && '🏆 '}
                        {side.team !== null && `${SIDE_LABEL[side.team]} — `}
                        {side.sessions
                          .map((s) => nameById.get(s.player_id) ?? 'Joueur supprimé')
                          .join(' & ')}
                      </span>
                      <span className="match-card__total">{side.score}</span>
                    </li>
                  ))}
                </ul>
              </Link>
            </li>
          )
        })}
      </ul>

      {hasMore && (
        <button type="button" className="button-secondary history__more" onClick={loadMore}>
          Voir plus de parties
        </button>
      )}
    </div>
  )
}
