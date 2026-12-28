'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { DeleteMatchButton } from '@/components/DeleteMatchButton'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { SetupNotice } from '@/components/SetupNotice'
import { SIDE_LABEL, type Side } from '@/lib/fletanque'
import { isTurnGame } from '@/lib/gameCatalog'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { matchSheet, matchTitle } from '@/lib/matchOutcome'
import { groupBySizes, POWER_BY_ID } from '@/lib/powers'
import { dartLabel, sessionTotal, volleys } from '@/lib/scoring'
import type { SessionRow } from '@/lib/useLeague'
import { useMatchSessions } from '@/lib/useSessions'

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})

export default function PartiePage() {
  const { id } = useParams<{ id: string }>()
  const { players, loading, error, configured } = useLeagueContext()
  const { sessions: matchSessions, error: sessionsError } = useMatchSessions(id)

  if (!configured) return <SetupNotice />
  if (error || sessionsError) {
    return <p className="notice notice--error">Erreur : {error ?? sessionsError}</p>
  }
  if (loading || matchSessions === null) return <p className="empty">Chargement de la partie…</p>

  if (matchSessions.length === 0) {
    return (
      <div className="empty">
        <p className="empty__title">Partie introuvable</p>
        <p>
          Cette partie a peut-être été supprimée.{' '}
          <Link href="/historique">Retour à l’historique</Link>.
        </p>
      </div>
    )
  }

  const nameById = new Map(players.map((p) => [p.id, p.name]))
  const nameOf = (session: SessionRow) => nameById.get(session.player_id) ?? 'Joueur supprimé'
  const { mode, fletanque: flet, created_at } = matchSessions[0]
  const sheet = matchSheet(matchSessions)
  const title = matchTitle(sheet, nameOf)
  if (flet) {
    // La flétanque se lit par équipe : quatre lignes, deux camps, un déroulé
    // de mènes partagé.
    const roster = (team: Side | null) =>
      sheet.sides
        .find((side) => side.team === team)
        ?.sessions.map(nameOf)
        .join(' & ')

    return (
      <div className="stack">
        <div className="profil-head">
          <Link href="/historique" className="button-ghost">
            ← Historique
          </Link>
          <div>
            <h2 className="profil-head__name">{title}</h2>
            <p className="board__record">{dateFormat.format(new Date(created_at))}</p>
          </div>
        </div>

        {sheet.sides.map(({ team, sessions, score, won }) => (
          <section
            key={team}
            className={won ? 'match-detail match-detail--winner' : 'match-detail'}
          >
            <div className="match-detail__head">
              <PlayerAvatar name={nameOf(sessions[0])} leader={won} />
              <span className="match-detail__name">
                {won && '🏆 '}
                {team !== null && SIDE_LABEL[team]} — {roster(team)}
              </span>
              <span className="match-detail__total">{score}</span>
            </div>
          </section>
        ))}

        <section className="match-detail">
          <div className="match-detail__volleys">
            {flet.menes.map((mene, i) => (
              <div key={i} className="volley-line">
                <span className="volley-line__label">Mène {i + 1}</span>
                <span className="volley-line__darts">
                  {mene.holder === null
                    ? 'nulle — rejouée'
                    : `${SIDE_LABEL[mene.holder]} · ${roster(mene.holder)}`}
                </span>
                <span className="volley-line__total">{mene.points}</span>
              </div>
            ))}
          </div>
        </section>
        <DeleteMatchButton sessionIds={matchSessions.map((s) => s.id)} />
      </div>
    )
  }

  return (
    <div className="stack">
      <div className="profil-head">
        <Link href="/historique" className="button-ghost">
          ← Historique
        </Link>
        <div>
          <h2 className="profil-head__name">{title}</h2>
          <p className="board__record">{dateFormat.format(new Date(created_at))}</p>
        </div>
      </div>

      {sheet.sides.map(({ sessions: [session], score, won }) => {
        const name = nameOf(session)
        const power = session.powers ? POWER_BY_ID[session.powers.power] : null
        const copied = session.powers?.copied ? POWER_BY_ID[session.powers.copied] : null
        return (
          <section
            key={session.id}
            className={won ? 'match-detail match-detail--winner' : 'match-detail'}
          >
            <div className="match-detail__head">
              <PlayerAvatar name={name} leader={won} />
              <span className="match-detail__name">
                {won && '🏆 '}
                {name}
              </span>
              <span className="match-detail__total">{score}</span>
            </div>
            {power && session.powers && (
              <p className="match-detail__power">
                {power.emoji} « {power.title} »{copied ? ` → copie de « ${copied.title} »` : ''} —{' '}
                {session.powers.used ? 'utilisé' : 'gardé en poche'}
                {session.powers.bonus > 0 && ` · bonus +${session.powers.bonus}`}
              </p>
            )}
            <div className="match-detail__volleys">
              {(session.powers
                ? groupBySizes(session.darts, session.powers.volleySizes)
                : volleys(session.darts)
              ).map((volley, i) => {
                const volleyTotal = sessionTotal(volley)
                return (
                  <div key={i} className="volley-line">
                    <span className="volley-line__label">Volée {i + 1}</span>
                    <span className="volley-line__darts">{volley.map(dartLabel).join('  ')}</span>
                    {/* Hors défi et 301, la somme d'une volée ne veut rien dire. */}
                    {!isTurnGame(mode) && (
                      <span
                        className={
                          volleyTotal === 180 ? 'volley-line__total b--180' : 'volley-line__total'
                        }
                      >
                        {volleyTotal}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
      <DeleteMatchButton sessionIds={matchSessions.map((s) => s.id)} />
    </div>
  )
}
