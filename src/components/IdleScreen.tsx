'use client'

import { type CSSProperties, useEffect, useState } from 'react'
import { updateReady, watchForUpdates } from '@/lib/appUpdate'
import { computeBadges } from '@/lib/badges'
import { isBirthday, moodOf } from '@/lib/calendar'
import { collectionOf } from '@/lib/collection'
import { readSkin } from '@/lib/dartSkins'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { hasMatchInProgress } from '@/lib/matchInProgress'
import { playerFigures } from '@/lib/playerFigures'
import { MIN_RANKED_GAMES } from '@/lib/ranking'
import { computeRecords } from '@/lib/records'
import { setRetro } from '@/lib/retro'
import { rankLabel, titleOf, wallOf } from '@/lib/rewards'
import { playableRencontres, replayTournament } from '@/lib/tournament'
import { monthKey, type PlayerRow } from '@/lib/useLeague'
import { useAllSessionStats } from '@/lib/useSessions'
import { useTournamentSessions, useTournaments } from '@/lib/useTournaments'
import { recapYear, type YearRecap, yearRecap } from '@/lib/yearRecap'
import { IdleBoard } from './IdleBoard'
import { PlayerAvatar } from './PlayerAvatar'

/** Délai sans souris ni clavier avant que l'écran d'attente prenne l'antenne. */
const IDLE_DELAY_MS = 2 * 60 * 1000
/** Durée d'affichage de chaque écran de la rotation. */
const SLIDE_MS = 12 * 1000
/** Un clic déplace toujours un peu la souris : en deçà, l'écran d'attente reste. */
const WAKE_TRAVEL_PX = 60
const WAKE_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const

const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const clockFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** « Défi d’octobre », « Défi de mars » : élision devant une voyelle. */
function challengeTitle(date: Date): string {
  const month = monthName.format(date)
  return /^[aeiouéâ]/i.test(month) ? `Défi d’${month}` : `Défi de ${month}`
}

/**
 * L'écran d'attente du kiosque : il prend l'antenne après deux minutes sans
 * activité, uniquement sur un poste à souris et jamais pendant une partie.
 * Un mouvement de souris rend la main ; un clic sans bouger lance une
 * fléchette pour rire.
 */
export function IdleWatcher() {
  const [idle, setIdle] = useState(false)
  const [throws, setThrows] = useState(0)

  useEffect(() => {
    // Sur téléphone, un écran qui s'allume tout seul gênerait plus qu'il n'aide.
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let timer: ReturnType<typeof setTimeout>
    const stopWatching = watchForUpdates()
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (hasMatchInProgress()) arm()
        // Personne ne joue : c'est le moment de charger la nouvelle version.
        else if (updateReady()) window.location.reload()
        else {
          travel = 0
          onAir = true
          setRetro(false)
          setThrows(0)
          setIdle(true)
        }
      }, IDLE_DELAY_MS)
    }
    let onAir = false
    let travel = 0
    let moved = 0
    const wake = (event: Event) => {
      if (onAir && event.type === 'pointerdown') {
        travel = 0
        setThrows((n) => n + 1)
        return
      }
      if (onAir && event instanceof PointerEvent && event.type === 'pointermove') {
        if (event.timeStamp - moved > 1000) travel = 0
        moved = event.timeStamp
        travel += Math.abs(event.movementX) + Math.abs(event.movementY)
        if (travel < WAKE_TRAVEL_PX) return
      }
      onAir = false
      setIdle(false)
      arm()
    }
    for (const event of WAKE_EVENTS) window.addEventListener(event, wake, { passive: true })
    arm()
    return () => {
      clearTimeout(timer)
      stopWatching()
      for (const event of WAKE_EVENTS) window.removeEventListener(event, wake)
    }
  }, [])

  return idle ? <IdleScreen throws={throws} /> : null
}

type Slide =
  | 'anniversaire'
  | 'tournoi'
  | 'annee'
  | 'defi'
  | 'records'
  | 'joueur'
  | 'legendes'
  | 'appel'

function IdleScreen({ throws }: { throws: number }) {
  const { players, stats, gameCounts } = useLeagueContext()
  const { rows } = useAllSessionStats()
  const { tournaments } = useTournaments()
  const { sessions: tournamentSessions } = useTournamentSessions()
  const [step, setStep] = useState(0)
  const [now, setNow] = useState(() => new Date())
  // Point de départ de la rotation des fiches joueur, tiré une fois par réveil.
  const [seed] = useState(() => Math.floor(Math.random() * 1000))

  useEffect(() => {
    const rotation = setInterval(() => {
      // Une version arrivée pendant l'écran d'attente se charge entre deux écrans.
      if (updateReady()) window.location.reload()
      else setStep((s) => s + 1)
    }, SLIDE_MS)
    const clock = setInterval(() => setNow(new Date()), 15 * 1000)
    return () => {
      clearInterval(rotation)
      clearInterval(clock)
    }
  }, [])

  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Joueur supprimé'
  /** Détenteurs d'un record : au-delà de deux, on résume pour tenir sur une ligne. */
  const holders = (ids: string[]) =>
    ids.length <= 2
      ? ids.map(name).join(' & ')
      : `${ids.slice(0, 2).map(name).join(', ')} et ${ids.length - 2} autre${ids.length > 3 ? 's' : ''}`
  const currentMonth = monthKey(now)

  const month = stats
    .filter((s) => s.month === currentMonth && s.sessions_count >= MIN_RANKED_GAMES)
    .sort((a, b) => b.best_total - a.best_total || a.sessions_count - b.sessions_count)
  const leader = month[0]

  const records = rows ? computeRecords(rows, stats, gameCounts).slice(0, 4) : []
  const retroYear = recapYear(now)
  const retro = rows && retroYear !== null ? yearRecap(rows, retroYear) : null
  const recent180 = rows
    ? rows
        .filter((r) => r.count_180 > 0)
        .slice(-3)
        .reverse()
    : []

  const contenders = players.filter((p) => stats.some((s) => s.player_id === p.id))
  const featured: PlayerRow | undefined =
    contenders[(seed + Math.floor(step / 4)) % Math.max(1, contenders.length)]

  // Le tournoi le plus récent, tant qu'il n'a pas de vainqueur : ses prochaines rencontres.
  const latest = tournaments?.[0]
  const tournamentView =
    latest && tournamentSessions
      ? replayTournament(
          latest,
          tournamentSessions.filter((s) => s.tournament_id === latest.id),
        )
      : null
  const upcoming =
    tournamentView && !tournamentView.finished ? playableRencontres(tournamentView).slice(0, 4) : []

  const celebrated = players.filter((p) => isBirthday(p.birthday, now))

  const skins = players.flatMap((p) => readSkin(p.dart) ?? [])

  const slides: Slide[] = [
    ...(celebrated.length > 0 ? (['anniversaire'] as const) : []),
    ...(upcoming.length > 0 ? (['tournoi'] as const) : []),
    ...(retro ? (['annee'] as const) : []),
    ...(month.length > 0 ? (['defi'] as const) : []),
    ...(records.length > 0 ? (['records'] as const) : []),
    ...(featured ? (['joueur'] as const) : []),
    // La colonne n'existe qu'une fois la migration v16 passée.
    ...(players.some((p) => 'legend_at' in p) ? (['legendes'] as const) : []),
    'appel',
  ]
  const index = step % slides.length
  const slide = slides[index]

  return (
    <div className="attente" role="region" aria-label="Écran d’attente">
      <IdleBoard shot={step} throws={throws} mood={moodOf(now)} skins={skins} />
      <header className="attente__bar">
        <span className="attente__bug" aria-hidden="true">
          <span>MyLegi</span>
          <span>Darts</span>
        </span>
        <time className="attente__clock" dateTime={now.toISOString()}>
          {clockFormat.format(now)}
        </time>
      </header>

      <div key={step} className="attente__stage">
        {slide === 'anniversaire' && (
          <div className="attente__call">
            <h2 className="attente__headline">
              Joyeux anniversaire {celebrated.map((p) => p.name).join(' et ')} !
            </h2>
            <p className="attente__lede">
              La cible {celebrated.length > 1 ? 'les' : 'l’'}
              {celebrated.length > 1 ? ' attend' : 'attend'} pour trois fléchettes d’honneur.
            </p>
          </div>
        )}

        {slide === 'tournoi' && latest && (
          <>
            <h2 className="attente__title">{latest.name}</h2>
            <ul className="attente__board">
              {upcoming.map((r) => (
                <li key={r.slot} className="attente__row">
                  <span className="attente__name">
                    {name(r.a!)} <em className="attente__vs">contre</em> {name(r.b!)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="attente__ticker">
              <strong>À jouer</strong>
              <span>les rencontres se lancent depuis l’onglet Tournois</span>
            </p>
          </>
        )}

        {slide === 'annee' && retro && <YearSlide recap={retro} holders={holders} />}

        {slide === 'defi' && (
          <>
            <h2 className="attente__title">{challengeTitle(now)}</h2>
            <ol className="attente__board">
              {month.slice(0, 5).map((line, rank) => (
                <li
                  key={line.player_id}
                  className={rank === 0 ? 'attente__row attente__row--leader' : 'attente__row'}
                >
                  <span className="attente__rank">{rank + 1}</span>
                  <PlayerAvatar name={name(line.player_id)} leader={rank === 0} />
                  <span className="attente__name">{name(line.player_id)}</span>
                  <span className="attente__value">{line.best_total}</span>
                </li>
              ))}
            </ol>
          </>
        )}

        {slide === 'records' && (
          <>
            <h2 className="attente__title">Records de la ligue</h2>
            <ul className="attente__board">
              {records.map((entry) => (
                <li key={entry.id} className="attente__row">
                  <span className="attente__rank" aria-hidden="true">
                    {entry.icon}
                  </span>
                  <span className="attente__what">
                    <span className="attente__label">{entry.label}</span>
                    <span className="attente__name">{holders(entry.playerIds)}</span>
                  </span>
                  <span className="attente__value">{entry.value}</span>
                </li>
              ))}
            </ul>
            {recent180.length > 0 && (
              <p className="attente__ticker">
                <strong>Derniers 180</strong>
                {recent180.map((r) => (
                  <span key={r.id}>
                    {name(r.player_id)}, {dayFormat.format(new Date(r.created_at))}
                  </span>
                ))}
              </p>
            )}
          </>
        )}

        {slide === 'joueur' && featured && (
          <PlayerCard player={featured} currentMonth={currentMonth} />
        )}

        {slide === 'legendes' && <LegendWall players={players} />}

        {slide === 'appel' && (
          <div className="attente__call">
            {leader ? (
              <>
                <h2 className="attente__headline">Qui détrône {name(leader.player_id)} ?</h2>
                <p className="attente__lede">
                  {leader.best_total} points à battre au {challengeTitle(now).toLowerCase()}.
                </p>
              </>
            ) : (
              <>
                <h2 className="attente__headline">La cible attend son premier tireur</h2>
                <p className="attente__lede">Personne n’a encore joué ce mois-ci.</p>
              </>
            )}
            <p className="attente__games">
              Défi 4 volées, 301 ou flétanque : la partie se lance depuis l’onglet Jouer.
            </p>
          </div>
        )}
      </div>

      <footer className="attente__foot">
        <ol className="attente__progress" aria-hidden="true">
          {slides.map((s, i) => (
            <li
              key={s}
              className={
                i === index
                  ? 'attente__segment attente__segment--on'
                  : i < index
                    ? 'attente__segment attente__segment--done'
                    : 'attente__segment'
              }
              style={i === index ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
            />
          ))}
        </ol>
        <p className="attente__wake">Bougez la souris pour jouer</p>
      </footer>
    </div>
  )
}

/** La rétrospective de l'année : le bilan de saison, façon fin d'émission. */
function YearSlide({ recap, holders }: { recap: YearRecap; holders: (ids: string[]) => string }) {
  const figures = [
    { label: 'parties de défi', value: recap.games, who: `${recap.players} joueurs` },
    {
      label: '180',
      value: recap.count180,
      who: recap.count180 > 0 ? 'volées parfaites' : 'pas encore',
    },
    { label: 'plus de parties', value: recap.mostGames.value, who: holders(recap.mostGames.ids) },
    ...(recap.bestAverage
      ? [
          {
            label: 'meilleure moyenne',
            value: recap.bestAverage.value,
            who: holders(recap.bestAverage.ids),
          },
        ]
      : []),
  ]

  return (
    <div className="retro">
      <span className="retro__year" aria-hidden="true">
        {recap.year}
      </span>
      <h2 className="attente__title">Rétrospective {recap.year}</h2>
      <div className="retro__grid">
        <div className="retro__hero">
          <span className="retro__label">Record de l’année</span>
          <span className="retro__value retro__value--hero">{recap.best.value}</span>
          <span className="retro__who">{holders(recap.best.ids)}</span>
        </div>
        {figures.map((figure, i) => (
          <div
            key={figure.label}
            className="retro__figure"
            style={{ animationDelay: `${320 + i * 90}ms` }}
          >
            <span className="retro__label">{figure.label}</span>
            <span className="retro__value">{figure.value}</span>
            <span className="retro__who">{figure.who}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const engraved = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
/** Plaques tenant à l'écran ; au-delà, les plus anciennes laissent la place. */
const PLAQUES = 6

/** Le mur des légendes : une plaque gravée par joueur qui a tout réuni. */
function LegendWall({ players }: { players: PlayerRow[] }) {
  const plaques = wallOf(players)
  if (plaques.length === 0) {
    const { total } = collectionOf(computeBadges([]))
    return (
      <div className="attente__call">
        <h2 className="attente__headline">Le mur des légendes attend son premier nom</h2>
        <p className="attente__lede">
          {total} trophées à réunir. Le premier y reste gravé, avec la date.
        </p>
      </div>
    )
  }
  return (
    <>
      <h2 className="attente__title">Mur des légendes</h2>
      <ol className="legendes">
        {plaques.slice(-PLAQUES).map(({ player, rank, date }, i) => (
          <li key={player.id} className="plaque" style={{ '--i': i } as CSSProperties}>
            <span className="plaque__rank">{rankLabel(rank)}</span>
            <span className="plaque__name">{player.name}</span>
            <time className="plaque__date" dateTime={date.toISOString()}>
              100 % le {engraved.format(date)}
            </time>
          </li>
        ))}
      </ol>
    </>
  )
}

/** La fiche d'un joueur, façon incrustation de présentation avant un match. */
function PlayerCard({ player, currentMonth }: { player: PlayerRow; currentMonth: string }) {
  const { stats, gameCounts } = useLeagueContext()
  const own = stats.filter((s) => s.player_id === player.id)
  const played = gameCounts[player.id] ?? 0
  const thisMonth = own.find((s) => s.month === currentMonth)
  const figures = playerFigures(stats, player.id)
  const title = titleOf(player)

  return (
    <div className="attente__card">
      <div className="attente__card-head">
        <PlayerAvatar name={player.name} />
        <div>
          <h2 className="attente__card-name">{player.name}</h2>
          {player.nickname && <p className="attente__card-nick">« {player.nickname} »</p>}
          {title && <p className="attente__card-nick">{title}</p>}
        </div>
      </div>
      <dl className="attente__figures">
        {figures.map((figure) => (
          <div key={figure.label} className="attente__figure">
            <dt>{figure.label}</dt>
            <dd>{figure.value}</dd>
          </div>
        ))}
      </dl>
      <p className="attente__card-foot">
        {played} partie{played > 1 ? 's' : ''} jouée{played > 1 ? 's' : ''}
        {thisMonth
          ? ` · ${thisMonth.sessions_count} défi${thisMonth.sessions_count > 1 ? 's' : ''} ce mois-ci (record du mois : ${thisMonth.best_total})`
          : ' · pas encore de défi ce mois-ci'}
      </p>
    </div>
  )
}
