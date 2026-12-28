'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { BoardHandle } from '@/components/Board3D'
import { DartInput, preloadBoard } from '@/components/DartInput'
import { useDialog } from '@/components/Dialog'
import { EggCard } from '@/components/EggCard'
import { Entree } from '@/components/Entree'
import { LastVolley } from '@/components/LastVolley'
import { RollingNumber } from '@/components/RollingNumber'
import { Sacre } from '@/components/Sacre'
import { SetupNotice } from '@/components/SetupNotice'
import { SoundToggle } from '@/components/SoundToggle'
import { useToast } from '@/components/Toaster'
import { TurnGameScorer } from '@/components/TurnGameScorer'
import { isBirthday, MOOD_GREETING, moodOf } from '@/lib/calendar'
import { spokenCheckout, suggestCheckout } from '@/lib/checkout'
import { skinOf, stockSkin } from '@/lib/dartSkins'
import { fireConfetti, vibrate } from '@/lib/effects'
import { type Egg, eggFor, standing } from '@/lib/eggs'
import {
  drawOpener,
  type FletanqueEvent,
  migrateFletanqueJournal,
  otherSide,
  PLAYERS_PER_MATCH,
  POINTS_OPTIONS,
  replayFletanque,
  SIDE_LABEL,
  type Side,
  sessionFletanque,
  TARGET_SCORE,
  teamOf,
  teamPlayers,
} from '@/lib/fletanque'
import { gameLabel, isTurnGame, TURN_GAME_IDS, TURN_GAMES } from '@/lib/gameCatalog'
import { drawKillerNumbers } from '@/lib/games/killer'
import { drawShanghaiTargets, type ShanghaiState } from '@/lib/games/shanghai'
import {
  GHOST_ID,
  type Ghost,
  type GhostOption,
  gapCall,
  ghostGap,
  ghostOptions,
  summonGhost,
} from '@/lib/ghost'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { useLiveMatchPublisher } from '@/lib/liveMatch'
import { IN_PROGRESS_KEY, IN_PROGRESS_MAX_AGE_MS } from '@/lib/matchInProgress'
import { padVolley, replay301, START_301 } from '@/lib/play301'
import { playerFigures } from '@/lib/playerFigures'
import {
  canActivate,
  drawAssignments,
  type MatchEvent,
  POWER_BY_ID,
  type PowerEvent,
  type PowerId,
  replayPowers,
  sessionPowers,
  virageOptions,
} from '@/lib/powers'
import { shuffle } from '@/lib/random'
import { FLIGHT_MS } from '@/lib/realBoard'
import {
  DARTS_PER_SESSION,
  DARTS_PER_VOLLEY,
  type Dart,
  dartLabel,
  dartValue,
  PERFECT_VOLLEY,
  sessionTotal,
  VOLLEYS_PER_SESSION,
} from '@/lib/scoring'
import { signatureUrl } from '@/lib/signatures'
import {
  birthdayTune,
  crowd,
  fanfare,
  hush,
  playSignature,
  say,
  soundsEnabled,
  thock,
} from '@/lib/sound'
import { flopLine, volleyComment } from '@/lib/trashTalk'
import type { TurnSetup } from '@/lib/turnGames'
import { type GameMode, monthKey, type PlayerRow, type TournamentLink } from '@/lib/useLeague'
import { type RecapLine, type Verdict, verdictOf } from '@/lib/verdict'

/** Nom d'annonce : le surnom s'il existe, sinon le prénom. */
function stageName(player: PlayerRow | undefined): string {
  return player?.nickname ?? player?.name ?? '?'
}

/** URL de la signature sonore du joueur (MP3 d'entrée en scène), s'il en a une. */
function signatureOf(player: PlayerRow | undefined): string | null {
  return player?.signature_path ? signatureUrl(player.signature_path) : null
}

const entranceOf = (player: PlayerRow | null | undefined, rank: number): Entrance | null =>
  player ? { player, rank } : null

/** Relais annoncé : entrée en piste au premier tour du joueur, « À toi » ensuite. */
function relayText(player: PlayerRow | undefined, firstTurn: boolean): string {
  if (!firstTurn) return `À toi, ${stageName(player)} !`
  return isBirthday(player?.birthday, new Date())
    ? `Joyeux anniversaire, ${stageName(player)} !`
    : `${stageName(player)} entre en piste !`
}

/**
 * Une annonce, toujours dans cet ordre : ce qui vient de se passer (commentaire
 * de volée, bust…), puis le relais. Au premier tour d'un joueur, le relais est
 * son entrée en scène : l'image, la voix, et son thème qui prend la suite.
 */
interface Announcement {
  lead?: string
  relay?: string
  entrance?: Entrance | null
  /** Coup d'envoi : pas de volée à laisser lire avant l'entrée en scène. */
  opening?: boolean
  /** Un clin d'œil vient de passer : la volée a déjà été lue. */
  read?: boolean
}

/** Un joueur qui tire pour la première fois de la partie. */
interface Entrance {
  player: PlayerRow
  rank: number
}

/** Le temps de lire la volée achevée avant que la salle s'éteigne. */
const VOLLEY_READ_MS = 1800
/** Certaines voix n'annoncent jamais leur fin : le thème n'attend pas au-delà. */
const CALL_MAX_MS = 3000

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Le bruit de l'impact ; sur la cible 3D, il attend que la fléchette arrive. */
function hitFeedback(dart: Dart) {
  const kind =
    dart.sector === 0 ? 'miss' : dart.sector === 25 && dart.mult === 2 ? 'bull' : 'normal'
  if (dart.x === undefined) thock(kind)
  else setTimeout(() => thock(kind), FLIGHT_MS)
  vibrate(12)
}

/** Le fantôme n'a pas de rang de passage. */
const GHOST_RANK = -1

const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

const SECTORS = Array.from({ length: 20 }, (_, i) => i + 1)

interface StoredMatch {
  matchId: string
  startedAt: string
  order: string[]
  dartsByPlayer: Dart[][]
  gameMode: GameMode
  /** Présent quand la session se joue avec pouvoirs : le journal fait foi. */
  powers?: { assignments: PowerId[]; journal: MatchEvent[] }
  /** Présent en flétanque : l'équipe qui a ouvert, puis le journal des mènes. */
  fletanque?: { opener: Side; journal: FletanqueEvent[] }
  /** Présent dans les jeux au tour par tour : le tirage, puis les fléchettes dans l'ordre. */
  turn?: { setup: TurnSetup; journal: Dart[] }
  /** Présent quand la partie est une rencontre de tournoi. */
  tournament?: TournamentMatch
  /** Les clins d'œil déjà joués : chacun ne sort qu'une fois par partie. */
  eggs?: string[]
  /** Présent quand un joueur seul affronte une partie passée. */
  ghost?: Ghost
}

/** Une rencontre de tournoi jouée ici : le résultat s'y inscrit à l'enregistrement. */
interface TournamentMatch extends TournamentLink {
  /** « Poule A », « Demi-finales »… pour le bandeau. */
  label: string
}

/** Lit la rencontre de tournoi passée dans l'URL par la page des tournois. */
function tournamentFromUrl(): { link: TournamentMatch; mode: GameMode; order: string[] } | null {
  const params = new URLSearchParams(window.location.search)
  const id = params.get('tournoi')
  const slot = params.get('rencontre')
  const mode = params.get('jeu')
  const a = params.get('a')
  const b = params.get('b')
  if (!id || !slot || !mode || !a || !b) return null
  if (mode !== 'volees' && mode !== '301' && !isTurnGame(mode)) return null
  return { link: { id, slot, label: params.get('titre') ?? 'Rencontre' }, mode, order: [a, b] }
}

/** Un coup d'éclat en cours de célébration. */
interface Moment {
  title: string
  name: string
  /** Le ralenti tourne sur la cible 3D : un bandeau suffit, l'image fait le reste. */
  replay: boolean
}

/** Un clin d'œil à l'écran ; `finish` rend la main à la partie. */
interface Wink {
  egg: Egg
  name: string
  finish: (speech: Promise<void> | null) => void
}

function loadStoredMatch(): StoredMatch | null {
  try {
    const raw = localStorage.getItem(IN_PROGRESS_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredMatch
    const fresh = Date.now() - new Date(stored.startedAt).getTime() < IN_PROGRESS_MAX_AGE_MS
    if (fresh && Array.isArray(stored.order) && Array.isArray(stored.dartsByPlayer)) {
      const mode: GameMode =
        stored.gameMode === '301' || stored.gameMode === 'fletanque' || isTurnGame(stored.gameMode)
          ? stored.gameMode
          : 'volees'
      return { ...stored, gameMode: mode }
    }
  } catch {
    // stockage corrompu : on repart d'une session vierge
  }
  localStorage.removeItem(IN_PROGRESS_KEY)
  return null
}

export default function TirerPage() {
  const router = useRouter()
  const toast = useToast()
  const ask = useDialog()
  const { players, stats, punchlines, loading, error, configured, saveSessions } =
    useLeagueContext()
  const { publish, stop: stopLive } = useLiveMatchPublisher()

  // L'annonceur parle ; son coupé, il écrit (toast) pour ne rien perdre.
  const announce = ({ relay = '', entrance = null, opening, read, ...rest }: Announcement) => {
    const mood = opening ? moodOf(new Date()) : null
    const lead = [mood && MOOD_GREETING[mood], rest.lead].filter(Boolean).join(' ')
    if (entrance) {
      void bringOn(entrance, lead, relay, opening || read ? 0 : VOLLEY_READ_MS)
      return
    }
    const full = [lead, relay].filter(Boolean).join(' ')
    if (!full) return
    if (soundsEnabled()) void say(full)
    else toast(full)
  }

  const [entrance, setEntrance] = useState<Entrance | null>(null)
  /** Change dès que l'entrée annoncée n'a plus lieu d'être : lancer, annulation, abandon, clic. */
  const entranceRef = useRef(0)
  function dropEntrance() {
    entranceRef.current += 1
    setEntrance(null)
  }

  /** Fait entrer un joueur : le commentaire d'abord, puis l'image, la voix et son thème. */
  async function bringOn(next: Entrance, lead: string, relay: string, readMs: number) {
    entranceRef.current += 1
    const ticket = entranceRef.current
    if (lead && !soundsEnabled()) toast(lead)
    await Promise.all([lead ? say(lead) : null, wait(readMs)])
    if (entranceRef.current !== ticket) return
    setEntrance(next)
    const birthday = isBirthday(next.player.birthday, new Date())
    if (birthday) void fireConfetti('record')
    await Promise.race([say(relay), wait(CALL_MAX_MS)])
    if (entranceRef.current !== ticket) return
    const signature = signatureOf(next.player)
    if (signature && soundsEnabled()) void playSignature(signature)
    else if (birthday) birthdayTune()
  }

  const [gameMode, setGameMode] = useState<GameMode>('volees')
  const [order, setOrder] = useState<string[]>([])
  const [started, setStarted] = useState(false)
  const [dartsByPlayer, setDartsByPlayer] = useState<Dart[][]>([])
  const [matchId, setMatchId] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /** Le bouton qui a lancé l'enregistrement en cours, pour afficher son libellé d'attente. */
  const [pendingRematch, setPendingRematch] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [moment, setMoment] = useState<Moment | null>(null)
  const [wink, setWink] = useState<Wink | null>(null)
  const [playedEggs, setPlayedEggs] = useState<string[]>([])
  /** Le sacre n'a lieu que pour une partie finie sous nos yeux, pas pour une partie reprise. */
  const [ceremony, setCeremony] = useState<'off' | 'armed' | 'done'>('off')
  const boardRef = useRef<BoardHandle>(null)
  // Pouvoirs : opt-in au lancement, journal unique (fléchettes + activations).
  const [powersEnabled, setPowersEnabled] = useState(false)
  const [assignments, setAssignments] = useState<PowerId[] | null>(null)
  const [journal, setJournal] = useState<MatchEvent[]>([])
  /** Index (dans order) du joueur dont le pouvoir attend un paramètre. */
  const [powerDialog, setPowerDialog] = useState<number | null>(null)
  // Flétanque : l'équipe qui ouvre est tirée au sort, tout le reste découle
  // du journal des décomptes de mène.
  const [fletOpener, setFletOpener] = useState<Side | null>(null)
  const [fletJournal, setFletJournal] = useState<FletanqueEvent[]>([])
  /** Équipe désignée comme gagnante de la mène, en attente de ses points. */
  const [menePick, setMenePick] = useState<Side | null>(null)
  // Jeux au tour par tour : le tirage du lancement, puis les fléchettes dans
  // l'ordre où elles ont été lancées — le moteur en déduit tout le reste.
  const [turnSetup, setTurnSetup] = useState<TurnSetup | null>(null)
  const [turnJournal, setTurnJournal] = useState<Dart[]>([])
  const [tournamentMatch, setTournamentMatch] = useState<TournamentMatch | null>(null)
  /** Le fantôme choisi, puis affronté. Au lancement, `start` l'écarte s'il ne vaut plus. */
  const [ghost, setGhost] = useState<Ghost | null>(null)
  /** Le fantôme en cours de chargement. */
  const [summoning, setSummoning] = useState<GhostOption['kind'] | null>(null)

  useEffect(preloadBoard, [])

  // Reprend une session interrompue (changement d'onglet, rechargement).
  useEffect(() => {
    const stored = loadStoredMatch()
    if (stored) {
      setOrder(stored.order)
      setDartsByPlayer(stored.dartsByPlayer)
      setMatchId(stored.matchId)
      setStartedAt(stored.startedAt)
      setGameMode(stored.gameMode)
      if (stored.powers) {
        setAssignments(stored.powers.assignments)
        setJournal(stored.powers.journal)
        setPowersEnabled(true)
      }
      if (stored.fletanque) {
        setFletOpener(stored.fletanque.opener)
        setFletJournal(migrateFletanqueJournal(stored.fletanque.journal))
      }
      if (stored.turn) {
        setTurnSetup(stored.turn.setup)
        setTurnJournal(stored.turn.journal)
      }
      if (stored.tournament) setTournamentMatch(stored.tournament)
      setPlayedEggs(stored.eggs ?? [])
      setGhost(stored.ghost ?? null)
      setStarted(true)
      return
    }
    // Sinon, une rencontre de tournoi peut arriver toute réglée par l'URL.
    const fromUrl = tournamentFromUrl()
    if (fromUrl) {
      setGameMode(fromUrl.mode)
      setOrder(fromUrl.order)
      setPowersEnabled(false)
      setTournamentMatch(fromUrl.link)
    }
  }, [])

  const replays = useMemo(
    () => (gameMode === '301' ? dartsByPlayer.map(replay301) : []),
    [gameMode, dartsByPlayer],
  )

  // Rejeu du journal de flétanque : scores et équipe qui ouvre en découlent —
  // comme pour les pouvoirs, l'annulation est gratuite.
  const fletanqueActive = started && gameMode === 'fletanque' && fletOpener !== null
  const fletReplay = useMemo(
    () => (fletOpener === null ? null : replayFletanque(fletOpener, fletJournal)),
    [fletOpener, fletJournal],
  )

  const turnGame = isTurnGame(gameMode) ? gameMode : null
  const turnActive = started && turnGame !== null && turnSetup !== null
  const turnReplay = useMemo(
    () =>
      turnGame !== null && turnSetup !== null
        ? TURN_GAMES[turnGame].replay(order.length, turnSetup, turnJournal)
        : null,
    [turnGame, turnSetup, order.length, turnJournal],
  )

  // Rejeu du journal des pouvoirs : toute la partie en découle.
  const powersActive = started && gameMode === 'volees' && assignments !== null
  const powersReplay = useMemo(
    () => (assignments !== null ? replayPowers(order.length, assignments, journal) : null),
    [assignments, order.length, journal],
  )

  // Sauvegarde locale de la session en cours + diffusion en direct.
  useEffect(() => {
    if (!started || matchId === null || startedAt === null) return
    const withPowers = powersActive && powersReplay !== null && assignments !== null
    const withFletanque = fletanqueActive && fletReplay !== null && fletOpener !== null
    const withTurn = turnActive && turnReplay !== null && turnSetup !== null && turnGame !== null
    localStorage.setItem(
      IN_PROGRESS_KEY,
      JSON.stringify({
        matchId,
        startedAt,
        order,
        dartsByPlayer: withPowers
          ? powersReplay.dartsByPlayer
          : withTurn
            ? turnReplay.dartsByPlayer
            : dartsByPlayer,
        gameMode,
        ...(withPowers ? { powers: { assignments, journal } } : {}),
        ...(withFletanque ? { fletanque: { opener: fletOpener, journal: fletJournal } } : {}),
        ...(withTurn ? { turn: { setup: turnSetup, journal: turnJournal } } : {}),
        ...(tournamentMatch ? { tournament: tournamentMatch } : {}),
        eggs: playedEggs,
        ...(ghost ? { ghost } : {}),
      } satisfies StoredMatch),
    )
    const thrown = dartsByPlayer.reduce((sum, d) => sum + d.length, 0)
    const done = withTurn
      ? turnReplay.finished
      : withFletanque
        ? fletReplay.finished
        : withPowers
          ? powersReplay.finished
          : gameMode === '301'
            ? replays.some((r) => r.finished)
            : thrown === order.length * DARTS_PER_SESSION
    publish({
      id: matchId,
      startedAt,
      finished: done,
      mode: gameMode,
      players: order.map((id) => {
        const player = players.find((p) => p.id === id)
        return { id, name: player?.name ?? '?', nickname: player?.nickname ?? null }
      }),
      darts: withPowers
        ? powersReplay.dartsByPlayer
        : withTurn
          ? turnReplay.dartsByPlayer
          : dartsByPlayer,
      ...(withTurn
        ? {
            turn: {
              current: turnReplay.current,
              round: turnReplay.round,
              lines: order.map((_, i) => TURN_GAMES[turnGame].view(turnReplay.state, i)),
            },
          }
        : {}),
      ...(withPowers
        ? {
            powers: {
              byPlayer: assignments.map((powerId, i) => {
                const held = powersReplay.holders[i]
                const def = POWER_BY_ID[held ?? powerId]
                return { emoji: def.emoji, title: def.title, used: held === null }
              }),
              totals: powersReplay.totals,
              current: powersReplay.current?.player ?? powersReplay.pendingHole?.player ?? null,
              round: powersReplay.current?.round ?? powersReplay.pendingHole?.round ?? 0,
            },
          }
        : {}),
      ...(withFletanque
        ? {
            fletanque: {
              scores: fletReplay.scores,
              mene: fletReplay.menes.length + 1,
              opener: fletReplay.opener,
            },
          }
        : {}),
    })
  }, [
    started,
    matchId,
    startedAt,
    order,
    dartsByPlayer,
    gameMode,
    replays,
    players,
    publish,
    powersActive,
    powersReplay,
    assignments,
    journal,
    fletanqueActive,
    fletReplay,
    fletOpener,
    fletJournal,
    turnActive,
    turnReplay,
    turnSetup,
    turnJournal,
    turnGame,
    tournamentMatch,
    playedEggs,
    ghost,
  ])

  // Si un joueur de la session restaurée a été supprimé entre-temps, on repart à zéro.
  useEffect(() => {
    if (!started || loading || order.length === 0) return
    if (order.some((id) => !players.some((p) => p.id === id))) {
      localStorage.removeItem(IN_PROGRESS_KEY)
      stopLive()
      setStarted(false)
      setOrder([])
      setDartsByPlayer([])
      setMatchId(null)
      setStartedAt(null)
      setFletOpener(null)
      setFletJournal([])
      setTurnSetup(null)
      setTurnJournal([])
    }
  }, [started, loading, order, players, stopLive])

  const bestByPlayer = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of stats) {
      map.set(s.player_id, Math.max(map.get(s.player_id) ?? 0, s.best_total))
    }
    return map
  }, [stats])

  // Verrou d'enregistrement : empêche d'insérer deux fois la même partie.
  const savedRef = useRef(false)

  if (!configured) return <SetupNotice />
  if (loading) return <p className="empty">Chargement…</p>
  if (error) return <p className="notice notice--error">Erreur : {error}</p>

  if (players.length === 0) {
    return (
      <div className="empty">
        <p className="empty__title">Personne à la ligne de tir</p>
        <p>Ajoutez des joueurs dans l’onglet Joueurs pour lancer une session.</p>
      </div>
    )
  }

  const thrownCount = dartsByPlayer.reduce((sum, d) => sum + d.length, 0)
  const totalDarts = order.length * DARTS_PER_SESSION
  const finished =
    started &&
    (turnActive && turnReplay !== null
      ? turnReplay.finished
      : fletanqueActive && fletReplay !== null
        ? fletReplay.finished
        : powersActive && powersReplay !== null
          ? powersReplay.finished
          : gameMode === '301'
            ? replays.some((r) => r.finished)
            : thrownCount === totalDarts)

  // Les volées alternent entre joueurs : volée 1 de chacun, puis volée 2, etc.
  // (en 301, les volées écourtées sont complétées par des ratés neutres,
  // la rotation reste donc exacte ; avec pouvoirs, le moteur fait foi)
  // Partie finie, la dernière volée reste à l'écran le temps des célébrations.
  const globalVolley = Math.floor((thrownCount - (finished ? 1 : 0)) / DARTS_PER_VOLLEY)
  const finalPowerTurn = powersActive && finished ? (powersReplay?.turns.at(-1) ?? null) : null
  const currentPlayerIndex =
    powersActive && powersReplay !== null
      ? (powersReplay.current?.player ??
        powersReplay.pendingHole?.player ??
        finalPowerTurn?.player ??
        0)
      : globalVolley % Math.max(1, order.length)
  const currentRound =
    powersActive && powersReplay !== null
      ? (powersReplay.current?.round ??
        powersReplay.pendingHole?.round ??
        finalPowerTurn?.round ??
        0)
      : Math.floor(globalVolley / Math.max(1, order.length))
  const currentDarts = dartsByPlayer[currentPlayerIndex] ?? []
  const currentVolley = currentDarts.slice(currentRound * DARTS_PER_VOLLEY)
  const currentPlayer = players.find((p) => p.id === order[currentPlayerIndex])
  const activeTurn = powersActive ? (powersReplay?.activeTurn ?? finalPowerTurn) : null
  // La volée qui vient de s'achever reste lisible quand la main passe.
  const previousVolley: { player: number; darts: Dart[] } | null = (() => {
    if (powersActive && powersReplay !== null) {
      const done = powersReplay.turns.filter(
        (t) => t !== activeTurn && t.darts.length >= t.size && t.darts.every((d) => d !== null),
      )
      const last = done[done.length - 1]
      return last ? { player: last.player, darts: last.darts as Dart[] } : null
    }
    if (globalVolley === 0) return null
    const index = globalVolley - 1
    const player = index % order.length
    const round = Math.floor(index / order.length)
    const darts = (dartsByPlayer[player] ?? []).slice(
      round * DARTS_PER_VOLLEY,
      (round + 1) * DARTS_PER_VOLLEY,
    )
    return darts.length > 0 ? { player, darts } : null
  })()
  const skins = order.map((id, i) =>
    skinOf(
      players.find((p) => p.id === id),
      i,
    ),
  )
  // Le fantôme lance en même temps que le joueur : ses fléchettes se déduisent
  // du nombre de celles déjà saisies, et l'annulation les retire d'elle-même.
  const ghostSkin =
    ghost &&
    skinOf(
      players.find((p) => p.id === ghost.playerId),
      GHOST_RANK,
    )
  const ghostDarts = ghost &&
    ghostSkin && {
      volley: ghost.darts.slice(
        currentRound * DARTS_PER_VOLLEY,
        currentRound * DARTS_PER_VOLLEY + currentVolley.length,
      ),
      last: ghost.darts.slice(
        (globalVolley - 1) * DARTS_PER_VOLLEY,
        globalVolley * DARTS_PER_VOLLEY,
      ),
      skin: ghostSkin,
    }
  const gap = ghost ? ghostGap(ghost, dartsByPlayer[0] ?? []) : 0
  // Le finish conseillé au 301, avec les fléchettes qui restent dans la volée.
  const checkout =
    gameMode === '301' && started && !finished
      ? suggestCheckout(
          replays[currentPlayerIndex]?.remaining ?? START_301,
          DARTS_PER_VOLLEY - currentVolley.length,
        )
      : null

  const fletPlayer = (index: number) => players.find((p) => p.id === order[index])
  const teamSpeech = (side: Side) => (side === 0 ? 'L’équipe A' : 'L’équipe B')
  const teamRoster = (side: Side) =>
    teamPlayers(side)
      .map((i) => fletPlayer(i)?.name ?? '…')
      .join(' & ')

  function toggleOrder(id: string) {
    setOrder((current) => {
      if (current.includes(id)) return current.filter((x) => x !== id)
      if (gameMode === 'fletanque' && current.length >= PLAYERS_PER_MATCH) {
        toast('La flétanque se joue à quatre : retirez un joueur pour en changer.')
        return current
      }
      return [...current, id]
    })
  }

  /** Le fantôme choisi, s'il vaut pour cette partie : un défi classé, joué seul par celui qui l'a appelé. */
  function ghostFor(lineupIds: string[]): Ghost | null {
    const alone = lineupIds.length === 1 && lineupIds[0] === ghost?.challenger
    return alone && gameMode === 'volees' && !powersEnabled ? ghost : null
  }

  async function callGhost(option: GhostOption) {
    const challenger = order[0]
    const name = players.find((p) => p.id === option.playerId)?.name ?? '?'
    setSummoning(option.kind)
    const found = await summonGhost(option, challenger, name)
    setSummoning(null)
    if (found) setGhost(found)
    else toast('Ce fantôme ne répond pas. Vérifiez la connexion, puis réessayez.')
  }

  /**
   * Lance la partie avec ces joueurs, dans cet ordre de passage. En revanche
   * (`rematch`), la flétanque garde ses équipes au lieu de les retirer.
   */
  function start(lineupIds: string[] = order, rematch = false, foe = ghostFor(lineupIds)) {
    if (lineupIds.length === 0) return
    if (gameMode === 'fletanque' && lineupIds.length !== PLAYERS_PER_MATCH) return
    savedRef.current = false
    if (lineupIds !== order) setOrder(lineupIds)
    setDartsByPlayer(lineupIds.map(() => []))
    setMatchId(crypto.randomUUID())
    setStartedAt(new Date().toISOString())
    setStarted(true)
    setSaveError(null)
    setMenePick(null)
    setMoment(null)
    setWink(null)
    setPlayedEggs([])
    setGhost(foe)
    setCeremony('off')

    if (turnGame !== null) {
      // Killer : chacun reçoit son numéro au lancement, révélé joueur par joueur.
      // Shanghai : les sept numéros à viser sont tirés au sort.
      const setup: TurnSetup =
        turnGame === 'killer'
          ? { numbers: drawKillerNumbers(lineupIds.length) }
          : turnGame === 'shanghai'
            ? { targets: drawShanghaiTargets() }
            : {}
      setTurnSetup(setup)
      setTurnJournal([])
      setFletOpener(null)
      setFletJournal([])
      setAssignments(null)
      setJournal([])
      setup.numbers?.forEach((number, i) => {
        toast(`🎯 ${players.find((p) => p.id === lineupIds[i])?.name ?? '?'} a le ${number}`)
      })
      if (setup.targets) toast(`🎯 Les numéros à viser : ${setup.targets.join(', ')}`)
      const first = players.find((p) => p.id === lineupIds[0])
      announce({
        lead: `${TURN_GAMES[turnGame].label}, c'est parti !${
          setup.targets ? ` Première manche : on vise le ${setup.targets[0]}.` : ''
        }`,
        entrance: entranceOf(first, 0),
        relay: relayText(first, true),
        opening: true,
      })
      return
    }
    setTurnSetup(null)
    setTurnJournal([])

    if (gameMode === 'fletanque') {
      // Les équipes sont tirées au sort : l'ordre de passage mélangé donne
      // l'équipe A (les deux premiers) et l'équipe B.
      const lineup = rematch ? lineupIds : shuffle(lineupIds)
      setOrder(lineup)
      const roster = (side: Side) =>
        teamPlayers(side)
          .map((i) => players.find((p) => p.id === lineup[i])?.name ?? '?')
          .join(' & ')
      for (const side of [0, 1] as Side[]) toast(`${SIDE_LABEL[side]} : ${roster(side)}`)
      // Tirage au sort de l'équipe qui ouvre, comme au but en pétanque.
      const opener = drawOpener()
      setFletOpener(opener)
      setFletJournal([])
      setAssignments(null)
      const first = players.find((p) => p.id === lineup[teamPlayers(opener)[0]])
      announce({
        lead: `Flétanque ! Premier à ${TARGET_SCORE} points. ${teamSpeech(opener)} ouvre la mène.`,
        entrance: entranceOf(first, teamPlayers(opener)[0]),
        relay: relayText(first, true),
        opening: true,
      })
      return
    }

    setFletOpener(null)
    setFletJournal([])
    const withPowers = gameMode === 'volees' && powersEnabled
    if (withPowers) {
      const drawn = drawAssignments(lineupIds.length)
      setAssignments(drawn)
      setJournal([])
      // Le tirage est révélé joueur par joueur, façon annonceur.
      drawn.forEach((powerId, i) => {
        const def = POWER_BY_ID[powerId]
        const player = players.find((p) => p.id === lineupIds[i])
        toast(`${def.emoji} ${player?.name ?? '?'} reçoit « ${def.title} » — ${def.description}`)
      })
    } else {
      setAssignments(null)
      setJournal([])
    }
    const first = players.find((p) => p.id === lineupIds[0])
    announce({
      lead:
        gameMode === '301'
          ? `301, c'est parti !`
          : withPowers
            ? 'Tirage des pouvoirs effectué !'
            : foe
              ? `Face au fantôme de ${foe.name} : ${foe.total} points à battre.`
              : `C'est parti !`,
      entrance: entranceOf(first, 0),
      relay: relayText(first, true),
      opening: true,
    })
  }

  /**
   * Au 301, le relais annonce aussi le finish du joueur suivant quand il est
   * à portée. `ownDarts` : les fléchettes du joueur qui vient de tirer, pas
   * encore dans l'état (utile quand il rejoue seul).
   */
  function withCheckout(relay: string, nextIndex: number, ownDarts: Dart[]): string {
    if (gameMode !== '301') return relay
    const darts = nextIndex === currentPlayerIndex ? ownDarts : (dartsByPlayer[nextIndex] ?? [])
    const call = spokenCheckout(replay301(darts).remaining)
    if (call === null) return relay
    return relay ? `${relay} ${call}` : call
  }

  /**
   * Un coup d'éclat : ralenti sur la cible 3D quand la fléchette peut être
   * rejouée, écran éclair sinon. Un coup qui finit la partie (`ending`) n'a pas
   * d'écran éclair : le sacre suit aussitôt. Se résout une fois la fête finie.
   */
  async function celebrate(
    dart: Dart,
    { title, name, call }: { title: string; name: string; call: string },
    ending = false,
  ) {
    const confetti = () => void fireConfetti('perfect')
    const playback = dart.x === undefined ? null : boardRef.current?.replay(confetti)
    if (!playback && ending) return
    setMoment({ title, name, replay: Boolean(playback) })
    crowd('cri')
    void say(call)
    vibrate([60, 60, 60, 60, 120])
    if (playback) await playback
    else {
      confetti()
      fanfare('perfect')
      await new Promise((resolve) => setTimeout(resolve, 1800))
    }
    setMoment(null)
  }

  const perfect = (player: PlayerRow) => ({
    title: '180 !',
    name: player.name,
    call: 'Cent quatre-vingts !',
  })

  /**
   * Une volée s'achève : le clin d'œil qu'elle mérite, s'il y en a un, puis la
   * suite. `winked` : la réplique du clin d'œil a tenu lieu de commentaire.
   */
  async function afterVolley(
    volley: Dart[],
    {
      rank,
      index,
      last = false,
      totals,
      challenge = false,
      before,
      previous,
    }: {
      rank: number
      index: number
      last?: boolean
      /** Le score de chacun, volée comprise. */
      totals: number[]
      /** Ces scores sont ceux du défi 4 volées. */
      challenge?: boolean
      /** Le score du tireur avant sa volée. */
      before: number
      previous: Dart[] | null
    },
    then: (winked: boolean) => void,
  ) {
    const player = players.find((p) => p.id === order[rank])
    const egg =
      player && matchId !== null
        ? eggFor(
            {
              volley,
              player: player.name,
              matchId,
              index,
              last,
              total: challenge ? totals[rank] : null,
              previous: previous && order.length > 1 ? sessionTotal(previous) : null,
              ...standing(totals, rank, before),
            },
            new Set(playedEggs),
          )
        : null
    if (!egg || !player) {
      then(false)
      return
    }
    setPlayedEggs([...playedEggs, egg.id])
    const speech = await new Promise<Promise<void> | null>((finish) => {
      setWink({ egg, name: player.name, finish })
    })
    setWink(null)
    const ticket = entranceRef.current
    if (speech) await Promise.race([speech, wait(CALL_MAX_MS)])
    // Le joueur suivant a déjà tiré, ou la partie est finie : plus rien à annoncer.
    if (entranceRef.current === ticket) then(true)
  }

  function announceVolley(
    volleyTotal: number,
    sessionDone: boolean,
    ownDarts: Dart[] = [],
    winked = false,
  ) {
    const commentaire = winked ? null : volleyComment(volleyTotal, punchlines)
    // Le commentaire s'affiche pendant que l'annonceur le dit ; son coupé,
    // c'est announce qui l'écrit, relais compris.
    if (commentaire && soundsEnabled()) toast(commentaire)
    const nextIndex = (globalVolley + 1) % Math.max(1, order.length)
    const nextPlayer = players.find((p) => p.id === order[nextIndex])
    const firstTurn = (dartsByPlayer[nextIndex] ?? []).length === 0
    const relais = !sessionDone && order.length > 1 ? relayText(nextPlayer, firstTurn) : ''
    announce({
      lead: commentaire ?? '',
      entrance: relais && firstTurn ? entranceOf(nextPlayer, nextIndex) : null,
      relay: sessionDone
        ? relais
        : ghost
          ? gapCall(ghostGap(ghost, ownDarts))
          : withCheckout(relais, nextIndex, ownDarts),
      read: winked,
    })
  }

  function setPlayerDarts(playerIndex: number, darts: Dart[]) {
    setDartsByPlayer((current) => current.map((d, i) => (i === playerIndex ? darts : d)))
  }

  /** Volée tout juste complétée par la dernière fléchette du journal, s'il y en a une. */
  function completedTurn(
    before: NonNullable<typeof powersReplay>,
    after: NonNullable<typeof powersReplay>,
  ) {
    const full = (t: (typeof after.turns)[number]) =>
      t.darts.length >= t.size && t.darts.every((d) => d !== null)
    for (let i = 0; i < after.turns.length; i++) {
      if (full(after.turns[i]) && (before.turns[i] === undefined || !full(before.turns[i]))) {
        const turn = after.turns[i]
        const volleyIndex = after.turns.slice(0, i).filter((t) => t.player === turn.player).length
        return { turn, total: after.effectiveVolleyTotals[turn.player][volleyIndex] }
      }
    }
    return null
  }

  function throwPowersDart(dart: Dart) {
    if (powersReplay === null || assignments === null || powersReplay.finished) return
    hitFeedback(dart)
    const nextJournal: MatchEvent[] = [...journal, { kind: 'dart', dart }]
    const after = replayPowers(order.length, assignments, nextJournal)
    setJournal(nextJournal)
    setCeremony('armed')

    const completed = completedTurn(powersReplay, after)
    if (completed === null) return
    const { turn, total: volleyTotal } = completed
    if (volleyTotal === PERFECT_VOLLEY && currentPlayer) {
      void celebrate(dart, perfect(currentPlayer)).then(() => relayPowers(volleyTotal, after))
      return
    }
    void afterVolley(
      turn.darts as Dart[],
      {
        rank: turn.player,
        index: turn.round,
        last: turn.round === VOLLEYS_PER_SESSION - 1,
        totals: after.totals,
        challenge: true,
        before: after.totals[turn.player] - volleyTotal,
        previous: previousVolley?.darts ?? null,
      },
      (winked) => relayPowers(volleyTotal, after, winked),
    )
  }

  /** Commente la volée qui s'achève et appelle le joueur suivant (avec pouvoirs). */
  function relayPowers(
    volleyTotal: number,
    after: NonNullable<typeof powersReplay>,
    winked = false,
  ) {
    // Partie finie : la parole est au sacre.
    if (after.finished) return
    const commentaire = winked ? null : volleyComment(volleyTotal, punchlines)
    if (commentaire && soundsEnabled()) toast(commentaire)
    const nextPlayer =
      after.current !== null ? players.find((p) => p.id === order[after.current!.player]) : null
    const firstTurn =
      after.current !== null && after.dartsByPlayer[after.current.player].length === 0
    const relais = nextPlayer && order.length > 1 ? relayText(nextPlayer, firstTurn) : ''
    announce({
      lead: commentaire ?? '',
      entrance: relais && firstTurn ? entranceOf(nextPlayer, after.current!.player) : null,
      relay: relais,
      read: winked,
    })
  }

  /** Active un pouvoir (après validation) et l'annonce. */
  function activatePower(event: Omit<PowerEvent, 'kind'>) {
    if (assignments === null) return
    const check = canActivate(order.length, assignments, journal, event)
    if (!check.ok) {
      toast(check.reason)
      return
    }
    setJournal([...journal, { kind: 'power', ...event }])
    setCeremony('armed')
    setPowerDialog(null)
    const def = POWER_BY_ID[event.power]
    const actor = players.find((p) => p.id === order[event.actor])
    const targetId = event.target !== undefined ? order[event.target] : null
    const target = targetId !== null ? players.find((p) => p.id === targetId) : null
    announce({
      lead: `${stageName(actor)} dégaine ${def.title} !${target ? ` ${stageName(target)}, tiens-toi prêt.` : ''}`,
    })
  }

  /** Clôt la mène : `points` fléchettes devant pour `holder`, ou null/0 pour une mène nulle. */
  function closeMene(holder: Side | null, points: number) {
    dropEntrance()
    if (fletReplay === null || fletOpener === null || fletReplay.finished) return
    const next: FletanqueEvent[] = [...fletJournal, { kind: 'mene', holder, points }]
    const after = replayFletanque(fletOpener, next)
    setFletJournal(next)
    setMenePick(null)
    setCeremony('armed')
    vibrate([40, 60, 40])
    if (after.finished) return // la parole est au sacre
    announce({
      lead:
        holder !== null && points > 0
          ? `${teamSpeech(holder)} marque ${points} point${points > 1 ? 's' : ''} ! ${
              after.scores[0]
            } à ${after.scores[1]}. ${teamSpeech(after.opener)} ouvre la mène suivante.`
          : `Mène nulle, personne ne marque. ${teamSpeech(after.opener)} rouvre la mène.`,
    })
  }

  /** Une fléchette dans un jeu au tour par tour : le moteur dit ce qu'elle a changé. */
  function throwTurnDart(dart: Dart) {
    if (turnGame === null || turnSetup === null || turnReplay === null || turnReplay.finished)
      return
    hitFeedback(dart)
    const thrown = [...turnJournal, dart]
    const after = TURN_GAMES[turnGame].replay(order.length, turnSetup, thrown)
    setTurnJournal(thrown)
    setCeremony('armed')
    const thrower = turnReplay.current ?? 0
    const game = TURN_GAMES[turnGame]
    const start = game.replay(
      order.length,
      turnSetup,
      turnJournal.slice(0, turnJournal.length - turnReplay.volley.length),
    )
    const wrapUp = (then: (winked: boolean) => void) =>
      void afterVolley(
        [...turnReplay.volley, dart],
        {
          rank: thrower,
          index: turnReplay.round,
          totals: order.map((_, i) => game.total(after.state, i)),
          before: game.total(start.state, thrower),
          previous: turnReplay.lastVolley?.darts ?? null,
        },
        then,
      )
    if (after.finished) {
      const name = players.find((p) => p.id === order[thrower])?.name ?? '?'
      // Un Shanghai termine la partie sur-le-champ : il mérite son ralenti.
      if (turnGame === 'shanghai' && (after.state as ShanghaiState).shanghai !== null)
        void celebrate(dart, { title: 'Shanghai !', name, call: 'Shanghai !' }, true)
      else wrapUp(() => {}) // la parole est au sacre
      return
    }
    const nameAt = (i: number) => stageName(players.find((p) => p.id === order[i]))
    const lead = after.lastNote
      ? after.lastNote.text
          .replace('{lanceur}', nameAt(thrower))
          .replace(
            '{cible}',
            after.lastNote.target !== undefined ? nameAt(after.lastNote.target) : '',
          )
      : ''
    const next = after.current
    if (!after.volleyClosed || next === null || order.length < 2) {
      if (after.volleyClosed) wrapUp(() => lead && announce({ lead }))
      else if (lead) announce({ lead })
      return
    }
    const nextPlayer = players.find((p) => p.id === order[next])
    const firstTurn = after.dartsByPlayer[next].length === 0
    const entrance = firstTurn ? entranceOf(nextPlayer, next) : null
    const relay = relayText(nextPlayer, firstTurn)
    // Shanghai : chaque nouvelle manche annonce son numéro tiré au sort.
    if (turnGame === 'shanghai' && after.round > turnReplay.round) {
      const target = (after.state as ShanghaiState).targets[after.round]
      const manche = `Manche ${after.round + 1} : on vise le ${target} !`
      const both = lead ? `${lead} ${manche}` : manche
      wrapUp((read) => announce({ lead: both, entrance, relay, read }))
      return
    }
    wrapUp((read) => announce({ lead, entrance, relay, read }))
  }

  function throwDart(dart: Dart) {
    dropEntrance()
    if (turnActive) {
      throwTurnDart(dart)
      return
    }
    if (powersActive) {
      throwPowersDart(dart)
      return
    }
    if (finished) return
    hitFeedback(dart)
    setCeremony('armed')

    if (gameMode === '301') {
      const own = [...currentDarts, dart]
      const result = replay301(own)

      if (result.finished) {
        setPlayerDarts(currentPlayerIndex, padVolley(own))
        if (currentPlayer) {
          const finish = { title: 'Finish !', name: currentPlayer.name, call: 'Finish !' }
          void celebrate(dart, finish, true)
        }
        return
      }
      if (result.lastVolleyBusted) {
        // La volée est annulée et complétée : la main passe.
        setPlayerDarts(currentPlayerIndex, padVolley(own))
        const nextIndex = (globalVolley + 1) % Math.max(1, order.length)
        const nextPlayer = players.find((p) => p.id === order[nextIndex])
        const firstTurn = (dartsByPlayer[nextIndex] ?? []).length === 0
        const relais = order.length > 1 ? relayText(nextPlayer, firstTurn) : ''
        announce({
          lead: 'Bust ! La volée est annulée.',
          entrance: relais && firstTurn ? entranceOf(nextPlayer, nextIndex) : null,
          relay: withCheckout(relais, nextIndex, padVolley(own)),
        })
        return
      }
      setPlayerDarts(currentPlayerIndex, own)
      if (own.length % DARTS_PER_VOLLEY === 0) {
        const volleyTotal = sessionTotal(own.slice(-DARTS_PER_VOLLEY))
        const next = (winked = false) => announceVolley(volleyTotal, false, own, winked)
        if (volleyTotal === PERFECT_VOLLEY && currentPlayer) {
          void celebrate(dart, perfect(currentPlayer)).then(() => next())
        } else {
          void afterVolley(
            own.slice(-DARTS_PER_VOLLEY),
            {
              rank: currentPlayerIndex,
              index: currentRound,
              totals: replays.map((r, i) => (i === currentPlayerIndex ? result.scored : r.scored)),
              before: result.scored - volleyTotal,
              previous: previousVolley?.darts ?? null,
            },
            next,
          )
        }
      }
      return
    }

    const volleyAfterThrow = [...currentVolley, dart]
    if (volleyAfterThrow.length === DARTS_PER_VOLLEY) {
      const volleyTotal = sessionTotal(volleyAfterThrow)
      const over = thrownCount + 1 === totalDarts
      const own = [...currentDarts, dart]
      const best = currentPlayer && bestByPlayer.get(currentPlayer.id)
      // Une toute première partie est forcément un record : on ne la rejoue pas.
      const record =
        own.length === DARTS_PER_SESSION && best !== undefined && sessionTotal(own) > best
      // Fin de partie : la parole est au sacre, sauf seul, où personne ne gagne.
      const next = (winked = false) => {
        if (!over) announceVolley(volleyTotal, false, own, winked)
        else if (order.length === 1 && !ghost && !winked) announceVolley(volleyTotal, true)
      }
      if (volleyTotal === PERFECT_VOLLEY && currentPlayer) {
        void celebrate(dart, perfect(currentPlayer)).then(() => over || next())
      } else if (record && currentPlayer) {
        const call = `Nouveau record pour ${stageName(currentPlayer)} !`
        const title = `Record : ${sessionTotal(own)}`
        void celebrate(dart, { title, name: currentPlayer.name, call }).then(() => over || next())
      } else {
        const before = sessionTotal(currentDarts) - sessionTotal(currentVolley)
        void afterVolley(
          volleyAfterThrow,
          {
            rank: currentPlayerIndex,
            index: currentRound,
            last: currentRound === VOLLEYS_PER_SESSION - 1,
            totals: dartsByPlayer.map((d, i) => sessionTotal(i === currentPlayerIndex ? own : d)),
            challenge: true,
            before,
            previous: previousVolley?.darts ?? null,
          },
          next,
        )
      }
    }
    setPlayerDarts(currentPlayerIndex, [...currentDarts, dart])
  }

  function undo() {
    dropEntrance()
    if (turnActive) {
      if (turnJournal.length === 0) return
      setTurnJournal(turnJournal.slice(0, -1))
      return
    }
    // En flétanque comme avec les pouvoirs, le journal fait foi : retirer le
    // dernier décompte rend le score et l'équipe qui ouvre d'avant.
    if (fletanqueActive) {
      if (menePick !== null) {
        setMenePick(null)
        return
      }
      if (fletJournal.length === 0) return
      setFletJournal(fletJournal.slice(0, -1))
      setMenePick(null)
      return
    }
    // Avec pouvoirs : on retire le dernier événement du journal (fléchette ou
    // activation) — le rejeu restaure trous et pouvoirs automatiquement.
    if (powersActive) {
      if (journal.length === 0) return
      setJournal(journal.slice(0, -1))
      return
    }
    // En 301, une volée passée peut avoir été annulée ou complétée :
    // on ne revient que sur la volée en cours.
    if (gameMode === '301') {
      if (currentVolley.length === 0) return
      setPlayerDarts(currentPlayerIndex, currentDarts.slice(0, -1))
      return
    }
    if (thrownCount === 0) return
    const lastVolley = Math.floor((thrownCount - 1) / DARTS_PER_VOLLEY)
    const lastPlayerIndex = lastVolley % order.length
    setDartsByPlayer((current) =>
      current.map((darts, i) => (i === lastPlayerIndex ? darts.slice(0, -1) : darts)),
    )
  }

  function reset() {
    localStorage.removeItem(IN_PROGRESS_KEY)
    stopLive()
    setStarted(false)
    setDartsByPlayer([])
    setMatchId(null)
    setStartedAt(null)
    setSaveError(null)
    setAssignments(null)
    setJournal([])
    setPowerDialog(null)
    setFletOpener(null)
    setFletJournal([])
    setMenePick(null)
    setTurnSetup(null)
    setTurnJournal([])
    setTournamentMatch(null)
    dropEntrance()
    setMoment(null)
    setWink(null)
    setCeremony('off')
  }

  /**
   * Abandon avec garde-fou : rien à perdre tant que rien n'est saisi ; une
   * partie terminée mais pas enregistrée mérite un avertissement appuyé.
   */
  async function abandon() {
    const anything =
      thrownCount > 0 || journal.length > 0 || fletJournal.length > 0 || turnJournal.length > 0
    if (anything) {
      const answer = await ask(
        finished
          ? {
              title: 'Abandonner sans enregistrer ?',
              body: 'La partie est terminée mais pas encore enregistrée : ses scores seront perdus.',
              confirmLabel: 'Abandonner la partie',
              cancelLabel: 'Revenir',
              danger: true,
            }
          : {
              title: 'Abandonner la partie en cours ?',
              body: 'Les fléchettes déjà saisies seront perdues.',
              confirmLabel: 'Abandonner la partie',
              cancelLabel: 'Continuer à jouer',
              danger: true,
            },
      )
      if (!answer) return
    }
    reset()
  }

  /**
   * Enregistre la partie, puis quitte l'écran de jeu ou, en revanche,
   * relance aussitôt le même jeu avec les mêmes joueurs.
   */
  async function save(then: 'leave' | 'rematch' = 'leave') {
    // Verrou anti double-clic : une partie ne s'enregistre qu'une fois.
    if (saving || savedRef.current) return
    setSaving(true)
    setPendingRematch(then === 'rematch')
    const powersRows =
      powersActive && powersReplay !== null && assignments !== null
        ? sessionPowers(powersReplay, assignments)
        : null
    // En flétanque, aucune fléchette n'est notée : la ligne porte le score de
    // l'équipe du joueur et le déroulé des mènes.
    const fletRows = fletanqueActive && fletReplay !== null ? sessionFletanque(fletReplay) : null
    const turnEntry =
      turnActive && turnReplay !== null && turnGame !== null ? TURN_GAMES[turnGame] : null
    const entries = order.map((playerId, i) =>
      turnEntry !== null && turnReplay !== null
        ? {
            playerId,
            darts: padVolley(turnReplay.dartsByPlayer[i]),
            total: turnEntry.total(turnReplay.state, i),
            won: turnReplay.winners.includes(i),
          }
        : fletRows !== null && fletReplay !== null
          ? {
              playerId,
              darts: [],
              total: fletReplay.scores[teamOf(i)],
              won: fletReplay.winner === teamOf(i),
              fletanque: fletRows[i],
            }
          : powersRows !== null && powersReplay !== null
            ? {
                playerId,
                darts: powersReplay.dartsByPlayer[i],
                total: powersReplay.totals[i],
                powers: powersRows[i],
              }
            : gameMode === '301'
              ? {
                  playerId,
                  darts: dartsByPlayer[i],
                  total: replays[i].scored,
                  won: replays[i].finished,
                }
              : {
                  playerId,
                  darts: dartsByPlayer[i],
                  total: sessionTotal(dartsByPlayer[i]),
                },
    )
    const err = await saveSessions(
      entries,
      matchId,
      gameMode,
      tournamentMatch ? { id: tournamentMatch.id, slot: tournamentMatch.slot } : null,
    )
    if (err) {
      setSaving(false)
      setSaveError(err)
    } else {
      savedRef.current = true
      localStorage.removeItem(IN_PROGRESS_KEY)
      stopLive()
      // reset immédiat : le bouton disparaît, impossible de ré-enregistrer
      setStarted(false)
      setDartsByPlayer([])
      setMatchId(null)
      setStartedAt(null)
      setSaving(false)
      if (then === 'rematch') {
        toast('Partie enregistrée — revanche !', 'success')
        // Chacun ouvre à son tour : le joueur suivant commence la revanche.
        // En flétanque, les équipes restent les mêmes et l'ouverture est retirée.
        // Son record tombé, c'est cette partie-là qui devient le fantôme à battre.
        const own = dartsByPlayer[0]
        const beaten = ghost?.kind === 'record' && sessionTotal(own) > ghost.total
        const foe = beaten
          ? {
              ...ghost,
              darts: own,
              total: sessionTotal(own),
              createdAt: startedAt ?? ghost.createdAt,
            }
          : ghost
        start(gameMode === 'fletanque' ? order : [...order.slice(1), order[0]], true, foe)
        return
      }
      toast('Partie enregistrée — le classement est à jour', 'success')
      // Une rencontre de tournoi ramène au tournoi ; hors classement (301,
      // flétanque, pouvoirs…), direction l'historique plutôt que le tableau.
      const backToTournament = tournamentMatch !== null
      setTournamentMatch(null)
      router.push(
        backToTournament
          ? '/tournois'
          : gameMode !== 'volees' || powersRows !== null
            ? '/historique'
            : '/',
      )
    }
  }

  const entree = entrance !== null && (
    <Entree
      key={entrance.player.id}
      name={entrance.player.name}
      nickname={entrance.player.nickname}
      skin={skinOf(entrance.player, entrance.rank)}
      game={powersActive ? 'Pouvoirs' : gameLabel(gameMode)}
      figures={playerFigures(stats, entrance.player.id)}
      birthday={isBirthday(entrance.player.birthday, new Date())}
      board={boardRef}
      onDone={() => setEntrance(null)}
      onSkip={() => {
        dropEntrance()
        hush()
      }}
    />
  )

  const momentOverlay =
    moment !== null &&
    (moment.replay ? (
      <div className="replay">
        <div className="replay__card" role="status">
          <p className="replay__tag">Ralenti</p>
          <p className="replay__title">{moment.title}</p>
          <p className="replay__name">{moment.name}</p>
        </div>
        <button type="button" className="moment-skip" onClick={() => boardRef.current?.cut()}>
          Passer le ralenti
        </button>
      </div>
    ) : (
      <div className="flash180" role="status">
        <span className="flash180__score">{moment.title}</span>
        <span className="flash180__name">{moment.name}</span>
      </div>
    ))

  const clinDoeil = wink !== null && (
    <EggCard
      key={wink.egg.id}
      egg={wink.egg}
      name={wink.name}
      board={boardRef}
      onDone={wink.finish}
      onSkip={() => {
        hush()
        wink.finish(null)
      }}
    />
  )

  // Rencontre de tournoi : joueurs et jeu sont imposés, on ne fait que lancer.
  if (!started && tournamentMatch !== null) {
    const [first, second] = order.map((id) => players.find((p) => p.id === id))
    return (
      <div className="stack">
        <section className="fixture">
          <p className="fixture__stage">
            Tournoi · {tournamentMatch.label} · {gameLabel(gameMode)}
          </p>
          <p className="fixture__players">
            <span>{first?.name ?? '?'}</span>
            <span className="fixture__vs">contre</span>
            <span>{second?.name ?? '?'}</span>
          </p>
          <p className="fixture__hint">
            Le résultat s’inscrira au tournoi dès l’enregistrement de la partie.
          </p>
        </section>
        <button
          type="button"
          className="button-primary"
          onClick={() => start()}
          disabled={!first || !second}
        >
          Lancer la rencontre
        </button>
        <Link
          href="/tournois"
          className="button-ghost fixture__back"
          onClick={() => {
            setTournamentMatch(null)
            setOrder([])
          }}
        >
          Retour au tournoi
        </Link>
      </div>
    )
  }

  if (!started) {
    // Le bouton dit ce qui manque plutôt que de rester grisé sans explication.
    const needed =
      gameMode === 'fletanque'
        ? PLAYERS_PER_MATCH
        : turnGame !== null
          ? TURN_GAMES[turnGame].minPlayers
          : 1
    const missing = needed - order.length
    const foe = ghostFor(order)
    // Un fantôme n'a de sens qu'à un joueur, sur un défi classé.
    const rivals =
      order.length === 1 && gameMode === 'volees' && !powersEnabled
        ? ghostOptions(stats, order[0], monthKey(new Date()))
        : []
    const startLabel =
      order.length === 0
        ? 'Choisissez qui tire'
        : missing > 0
          ? `Encore ${missing} joueur${missing > 1 ? 's' : ''} à choisir`
          : gameMode === 'fletanque'
            ? 'Lancer la flétanque'
            : turnGame !== null
              ? `Lancer le ${TURN_GAMES[turnGame].label}`
              : foe
                ? 'Affronter le fantôme'
                : 'Commencer la partie'

    return (
      <div className="stack">
        <section>
          <h2 className="section-title">
            <span className="step">1</span> Le jeu
          </h2>
          <div className="chips" role="radiogroup" aria-label="Type de jeu">
            <button
              type="button"
              role="radio"
              aria-checked={gameMode === 'volees'}
              className={gameMode === 'volees' ? 'chip chip--on' : 'chip'}
              onClick={() => setGameMode('volees')}
            >
              Défi 4 volées
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={gameMode === '301'}
              className={gameMode === '301' ? 'chip chip--on' : 'chip'}
              onClick={() => setGameMode('301')}
            >
              301
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={gameMode === 'fletanque'}
              className={gameMode === 'fletanque' ? 'chip chip--on' : 'chip'}
              onClick={() => {
                setGameMode('fletanque')
                setOrder((current) => current.slice(0, PLAYERS_PER_MATCH))
              }}
            >
              🍹 Flétanque
            </button>
            {TURN_GAME_IDS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={gameMode === id}
                className={gameMode === id ? 'chip chip--on' : 'chip'}
                onClick={() => setGameMode(id)}
              >
                {TURN_GAMES[id].label}
              </button>
            ))}
          </div>
          {turnGame !== null && (
            <p className="mode-hint">
              {TURN_GAMES[turnGame].pitch}
              {TURN_GAMES[turnGame].minPlayers > 1 &&
                ` À ${TURN_GAMES[turnGame].minPlayers} joueurs minimum.`}{' '}
              Hors classement, mais compte dans les face-à-face.
            </p>
          )}
          {gameMode === '301' && (
            <p className="mode-hint">
              Premier à zéro exactement — dépasser annule la volée. Sortie sèche, sans double
              obligatoire. Ne compte pas au classement, mais nourrit les face-à-face.
            </p>
          )}
          {gameMode === 'fletanque' && (
            <p className="mode-hint">
              La pétanque aux fléchettes : deux contre deux, trois fléchettes chacun, et le
              cochonnet c’est le centre de la cible. L’équipe qui n’a pas le point relance jusqu’à
              le reprendre ; à la fin de la mène, elle marque autant de points qu’elle a de
              fléchettes devant la meilleure adverse. Premier à {TARGET_SCORE}. Hors classement.
            </p>
          )}
          {gameMode === 'volees' && (
            <button
              type="button"
              role="switch"
              aria-checked={powersEnabled}
              className="option-switch"
              onClick={() => setPowersEnabled((on) => !on)}
            >
              <span className="option-switch__text">
                <span className="option-switch__title">🃏 Variante avec pouvoirs</span>
                <span className="option-switch__hint">
                  {powersEnabled
                    ? 'Chaque joueur reçoit au hasard un pouvoir secret, utilisable une seule fois. Partie hors classement.'
                    : 'Un pouvoir secret par joueur. Partie hors classement.'}
                </span>
              </span>
              <span className="option-switch__track" aria-hidden="true">
                <span className="option-switch__thumb" />
              </span>
            </button>
          )}
        </section>
        <section>
          <h2 className="section-title">
            <span className="step">2</span>{' '}
            {gameMode === 'fletanque' ? 'Les quatre joueurs' : 'Qui tire ?'}
          </h2>
          <p className="mode-hint mode-hint--lead">
            {gameMode === 'fletanque'
              ? 'Les équipes sont tirées au sort au lancement.'
              : 'Touchez les joueurs dans l’ordre de passage.'}
          </p>
          <div className="chips">
            {players.map((p) => {
              const position = order.indexOf(p.id)
              const badge =
                position === -1 ? '' : gameMode === 'fletanque' ? '✓ ' : `${position + 1}. `
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={position !== -1}
                  className={position !== -1 ? 'chip chip--on' : 'chip'}
                  onClick={() => toggleOrder(p.id)}
                >
                  {badge}
                  {p.name}
                </button>
              )
            })}
          </div>
        </section>
        {rivals.length > 0 && (
          <section>
            <h2 className="section-title">
              <span className="step">3</span> Contre un fantôme ?
            </h2>
            <p className="mode-hint mode-hint--lead">
              Une partie passée se rejoue en même temps que la vôtre, fléchette par fléchette. Le
              défi compte normalement.
            </p>
            <div className="chips" role="radiogroup" aria-label="Fantôme à affronter">
              <button
                type="button"
                role="radio"
                aria-checked={foe === null}
                className={foe === null ? 'chip chip--on' : 'chip'}
                onClick={() => setGhost(null)}
              >
                Sans fantôme
              </button>
              {rivals.map((option) => {
                const chosen = foe?.kind === option.kind
                const label =
                  option.kind === 'record'
                    ? 'Son record'
                    : `${players.find((p) => p.id === option.playerId)?.name ?? '?'}, en tête ce mois-ci`
                return (
                  <button
                    key={option.kind}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    className={chosen ? 'chip chip--on' : 'chip'}
                    disabled={summoning !== null}
                    onClick={() => void callGhost(option)}
                  >
                    {summoning === option.kind ? 'Il arrive…' : `${label} : ${option.total}`}
                  </button>
                )
              })}
            </div>
          </section>
        )}
        <button
          type="button"
          className="button-primary"
          disabled={missing > 0 || summoning !== null}
          onClick={() => start()}
        >
          {startLabel}
        </button>
      </div>
    )
  }

  /** Le classement de la partie, vainqueur en tête. En flétanque, il compte les équipes. */
  function buildRecap(): RecapLine[] {
    const lines: RecapLine[] =
      fletanqueActive && fletReplay !== null
        ? ([0, 1] as Side[]).map((side) => ({
            playerId: `equipe-${side}`,
            rank: side,
            skin: stockSkin(side),
            name: `${SIDE_LABEL[side]} — ${teamRoster(side)}`,
            people: teamPlayers(side).map((i) => fletPlayer(i)?.name ?? '?'),
            total: fletReplay.scores[side],
            score: `${fletReplay.scores[side]} à ${fletReplay.scores[otherSide(side)]}`,
            won: fletReplay.winner === side,
            record: false,
            sub: null,
          }))
        : order.map((playerId, rank) => {
            const name = players.find((p) => p.id === playerId)?.name ?? '?'
            const base = {
              playerId,
              rank,
              skin: skins[rank],
              name,
              people: [name],
              won: false,
              record: false,
              sub: null,
            }
            if (turnReplay !== null && turnGame !== null) {
              const total = TURN_GAMES[turnGame].total(turnReplay.state, rank)
              const score = TURN_GAMES[turnGame].totalLabel(total)
              return { ...base, total, score, won: turnReplay.winners.includes(rank), sub: score }
            }
            if (powersActive && powersReplay !== null) {
              const total = powersReplay.totals[rank]
              const bonus = powersReplay.bonuses[rank]
              return {
                ...base,
                total,
                score: `${total} points`,
                sub: bonus > 0 ? `dont +${bonus} de bonus` : null,
              }
            }
            if (gameMode === '301') {
              const { scored, remaining, finished: won } = replays[rank]
              const score = won ? '301 franchi' : `reste ${remaining}`
              return { ...base, total: scored, score, won, sub: score }
            }
            const total = sessionTotal(dartsByPlayer[rank])
            return {
              ...base,
              total,
              score: `${total} points`,
              record: total > (bestByPlayer.get(playerId) ?? -1),
            }
          })
    if (ghost && ghostSkin) {
      const total = ghost.total
      const name = `Fantôme de ${ghost.name}`
      lines.push({
        playerId: GHOST_ID,
        rank: GHOST_RANK,
        skin: ghostSkin,
        name,
        people: [name],
        total,
        score: `${total} points`,
        won: false,
        record: false,
        sub: `défi du ${dayFormat.format(new Date(ghost.createdAt))}`,
      })
    }
    return lines.sort((a, b) => Number(b.won) - Number(a.won) || b.total - a.total)
  }

  /** Ce que l'annonceur dit du vainqueur, et le thème sur lequel il sort. */
  function crowning({ winners }: Verdict): { call: string; signature: string | null } {
    if (ghost) {
      const player = fletPlayer(0)
      const spectre = `le fantôme de ${ghost.name}`
      if (winners.length > 1)
        return { call: `Égalité entre ${stageName(player)} et ${spectre} !`, signature: null }
      return winners[0].playerId === GHOST_ID
        ? { call: `Le fantôme de ${ghost.name} l’emporte !`, signature: null }
        : {
            call: `${stageName(player)} bat ${ghost.kind === 'record' ? 'son propre fantôme' : spectre} !`,
            signature: signatureOf(player),
          }
    }
    const champions = winners.flatMap(({ rank }) =>
      gameMode === 'fletanque' ? teamPlayers(rank as Side).map(fletPlayer) : [fletPlayer(rank)],
    )
    const names = champions.map(stageName).join(' et ')
    const prize =
      gameMode === 'volees'
        ? 'la partie'
        : gameMode === 'fletanque'
          ? `la flétanque, ${winners[0].score}`
          : `le ${turnGame !== null ? TURN_GAMES[turnGame].label : '301'}`
    if (winners.length > 1) return { call: `Égalité entre ${names} !`, signature: null }
    return {
      call: `${names} ${champions.length > 1 ? 'remportent' : 'remporte'} ${prize} !`,
      signature: champions.map(signatureOf).find((url) => url !== null) ?? null,
    }
  }

  const recap = finished ? buildRecap() : []
  const outcome = verdictOf(recap)
  // Contre un fantôme, on joue seul : personne n'est dernier.
  const verdict = outcome && (ghost ? { ...outcome, last: [] } : outcome)
  // Tant que la fête dure, l'écran de partie reste en place derrière elle.
  const applauding = moment !== null || wink !== null
  const celebrating = ceremony === 'armed' && (applauding || verdict !== null)
  const sacre = finished && celebrating && !applauding && verdict !== null && (
    <Sacre
      verdict={verdict}
      game={powersActive ? 'Pouvoirs' : gameLabel(gameMode)}
      {...crowning(verdict)}
      pique={flopLine(matchId ?? '', punchlines)}
      board={boardRef}
      onDone={() => setCeremony('done')}
    />
  )

  if (finished && !celebrating) {
    return (
      <div className="stack">
        <section>
          <h2 className="section-title">
            {turnGame !== null
              ? `Fin de partie — ${TURN_GAMES[turnGame].label}`
              : gameMode === 'fletanque'
                ? 'Fin de partie — Flétanque'
                : gameMode === '301'
                  ? 'Fin de partie — 301'
                  : powersActive
                    ? 'Fin de partie — Pouvoirs'
                    : 'Fin de partie'}
          </h2>
          <div className="recap">
            {recap.map((line) => (
              <div
                key={line.playerId}
                className={line.record || line.won ? 'recap__row recap__row--record' : 'recap__row'}
              >
                <span className="recap__name">
                  {line.won && '🏆 '}
                  {line.name}
                </span>
                {line.record && <span className="recap__badge">Nouveau record</span>}
                {line.sub && !line.won && <span className="recap__badge">{line.sub}</span>}
                <RollingNumber className="recap__total" value={line.total} from={0} />
              </div>
            ))}
          </div>
        </section>
        {fletanqueActive && fletReplay !== null && (
          <section>
            <h2 className="section-title">Les mènes</h2>
            <div className="match-detail__volleys">
              {fletReplay.menes.map((mene, i) => (
                <div key={i} className="volley-line">
                  <span className="volley-line__label">Mène {i + 1}</span>
                  <span className="volley-line__darts">
                    {mene.holder === null
                      ? 'nulle — rejouée'
                      : `${SIDE_LABEL[mene.holder]} · ${teamRoster(mene.holder)}`}
                  </span>
                  <span className="volley-line__total">{mene.points}</span>
                </div>
              ))}
            </div>
          </section>
        )}
        {saveError && (
          <p className="notice notice--error" role="alert">
            L’enregistrement a échoué : {saveError}
          </p>
        )}
        <button
          type="button"
          className="button-primary"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving && !pendingRematch ? 'Enregistrement…' : 'Enregistrer les scores'}
        </button>
        {tournamentMatch === null && (
          <button
            type="button"
            className="button-secondary"
            disabled={saving}
            onClick={() => void save('rematch')}
          >
            {saving && pendingRematch ? 'Enregistrement…' : 'Enregistrer et lancer la revanche'}
          </button>
        )}
        <button type="button" className="button-ghost" onClick={() => void abandon()}>
          Abandonner la partie
        </button>
      </div>
    )
  }

  // Flétanque : pas de clavier de saisie — les quatre joueurs tirent toute
  // leur main, puis désignent l'équipe qui prend la mène et ses points.
  if (turnActive && turnReplay !== null && turnGame !== null) {
    return (
      <>
        <TurnGameScorer
          game={turnGame}
          replay={turnReplay}
          names={order.map((id) => players.find((p) => p.id === id)?.name ?? '?')}
          skins={skins}
          onThrow={throwDart}
          onUndo={undo}
          undoDisabled={turnJournal.length === 0}
          onAbandon={() => void abandon()}
          board={boardRef}
        />
        {momentOverlay}
        {clinDoeil}
        {sacre}
        {entree}
      </>
    )
  }

  if (fletanqueActive && fletReplay !== null) {
    const replay = fletReplay

    return (
      <>
        <div className="scorer">
          <div className="scorer__status">
            <div>
              <p className="scorer__volley">Flétanque · Mène {replay.menes.length + 1}</p>
              <p className="scorer__thrower" key={replay.opener}>
                {SIDE_LABEL[replay.opener]} ouvre
              </p>
            </div>
            <div className="scorer__actions">
              <SoundToggle />
              <button type="button" className="button-ghost" onClick={() => void abandon()}>
                Abandonner
              </button>
            </div>
          </div>

          <div className="flet-teams">
            {([0, 1] as Side[]).map((side) => (
              <section
                key={side}
                className={menePick === side ? 'flet-team flet-team--point' : 'flet-team'}
              >
                <div className="flet-team__head">
                  <span className="flet-team__label">
                    {SIDE_LABEL[side]}
                    {replay.opener === side && <em className="flet-team__point"> · ouvre</em>}
                  </span>
                  <RollingNumber className="flet-team__score" value={replay.scores[side]} />
                </div>
                <p className="flet-team__roster">{teamRoster(side)}</p>
              </section>
            ))}
          </div>

          <section className="flet-call">
            {menePick === null ? (
              <>
                <p className="flet-call__title">Qui prend la mène ?</p>
                <p className="flet-call__hint">
                  Une fois les douze fléchettes tirées, l’équipe la plus proche du centre prend la
                  mène.
                </p>
                <div className="flet-outcomes">
                  {([0, 1] as Side[]).map((side) => (
                    <button
                      key={side}
                      type="button"
                      className={`flet-outcome flet-outcome--${side === 0 ? 'a' : 'b'}`}
                      onClick={() => setMenePick(side)}
                    >
                      {SIDE_LABEL[side]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="flet-outcome flet-outcome--tie"
                    onClick={() => closeMene(null, 0)}
                  >
                    Mène nulle
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="flet-call__title">{SIDE_LABEL[menePick]} prend la mène</p>
                <p className="flet-call__hint">
                  Combien de ses fléchettes sont plus proches que la meilleure de{' '}
                  {SIDE_LABEL[otherSide(menePick)]} ?
                </p>
                <div className="flet-points">
                  {POINTS_OPTIONS.map((points) => (
                    <button
                      key={points}
                      type="button"
                      className="key key--sector"
                      onClick={() => closeMene(menePick, points)}
                    >
                      {points}
                    </button>
                  ))}
                </div>
              </>
            )}
            <button
              type="button"
              className="button-ghost"
              onClick={undo}
              disabled={menePick === null && fletJournal.length === 0}
            >
              {menePick === null ? 'Annuler la dernière mène' : 'Retour'}
            </button>
          </section>
        </div>
        {sacre}
        {entree}
      </>
    )
  }

  const slotCount = activeTurn ? activeTurn.size : DARTS_PER_VOLLEY
  const pendingSlot = powersActive ? (powersReplay?.pendingSlot ?? null) : null

  return (
    <>
      <div className="scorer">
        <div className="scorer__status">
          <div>
            <p className="scorer__volley">
              {gameMode === '301'
                ? `301 · volée ${currentRound + 1}`
                : powersActive
                  ? `🃏 Volée ${currentRound + 1} sur ${VOLLEYS_PER_SESSION}`
                  : `Volée ${currentRound + 1} sur ${VOLLEYS_PER_SESSION}`}
            </p>
            <p className="scorer__thrower" key={currentPlayer?.id}>
              {currentPlayer?.name}
              {pendingSlot !== null && <em> relance !</em>}
            </p>
          </div>
          <div className="scorer__actions">
            <SoundToggle />
            <button type="button" className="button-ghost" onClick={() => void abandon()}>
              Abandonner
            </button>
          </div>
        </div>

        {checkout !== null && (
          <p className="checkout" aria-live="polite">
            <span className="checkout__label">Finish</span>
            {checkout.map((dart, i) => (
              <span key={i} className="checkout__dart">
                {dartLabel(dart)}
              </span>
            ))}
          </p>
        )}

        <div className="scorer__slots">
          {Array.from({ length: slotCount }, (_, i) => {
            const dart = activeTurn ? activeTurn.darts[i] : currentVolley[i]
            return (
              <div key={i} className={dart ? 'slot slot--filled' : 'slot'}>
                <span className="slot__index">{i + 1}</span>
                {dart ? (
                  <>
                    <span className="slot__label">{dartLabel(dart)}</span>
                    <span className="slot__value">{dartValue(dart)}</span>
                  </>
                ) : (
                  <span className="slot__empty">{i === pendingSlot ? 'Relance' : ''}</span>
                )}
              </div>
            )
          })}
        </div>

        {previousVolley && order.length > 1 && (
          <LastVolley
            name={players.find((p) => p.id === order[previousVolley.player])?.name ?? '?'}
            darts={previousVolley.darts}
          />
        )}

        <ol className="scoreboard" aria-label={gameMode === '301' ? 'Points restants' : 'Scores'}>
          {order.map((playerId, i) => {
            const player = players.find((p) => p.id === playerId)
            return (
              <li
                key={playerId}
                className={
                  i === currentPlayerIndex
                    ? 'scoreboard__row scoreboard__row--active'
                    : 'scoreboard__row'
                }
                aria-current={i === currentPlayerIndex ? 'step' : undefined}
              >
                <span className="scoreboard__name">{player?.name}</span>
                <RollingNumber
                  className="scoreboard__score"
                  value={
                    powersActive && powersReplay !== null
                      ? powersReplay.totals[i]
                      : gameMode === '301'
                        ? (replays[i]?.remaining ?? START_301)
                        : sessionTotal(dartsByPlayer[i])
                  }
                />
              </li>
            )
          })}
          {ghost && (
            <li className="scoreboard__row scoreboard__row--ghost">
              <span className="scoreboard__who">
                <span className="scoreboard__name">Fantôme de {ghost.name}</span>
                <span className="scoreboard__detail">
                  {ghost.total} points le {dayFormat.format(new Date(ghost.createdAt))}
                </span>
              </span>
              <RollingNumber
                className="scoreboard__score"
                value={sessionTotal(ghost.darts.slice(0, thrownCount))}
              />
            </li>
          )}
        </ol>

        {ghost && thrownCount > 0 && (
          <p
            className={`ghost-gap ghost-gap--${gap > 0 ? 'devant' : gap < 0 ? 'derriere' : 'egal'}`}
          >
            <span className="ghost-gap__value">
              {gap > 0 ? `+${gap}` : gap < 0 ? `−${-gap}` : '='}
            </span>
            <span>
              {gap > 0
                ? 'devant le fantôme'
                : gap < 0
                  ? 'derrière le fantôme'
                  : 'à égalité avec le fantôme'}
            </span>
          </p>
        )}

        {powersActive && powersReplay !== null && assignments !== null && (
          <div className="powers-bar">
            {order.map((playerId, i) => {
              const held = powersReplay.holders[i]
              const def = POWER_BY_ID[held ?? assignments[i]]
              const player = players.find((p) => p.id === playerId)
              const ready =
                held !== null &&
                canActivate(order.length, assignments, journal, { power: held, actor: i }).ok
              return (
                <button
                  key={playerId}
                  type="button"
                  className={
                    held === null
                      ? 'power-chip power-chip--used'
                      : ready
                        ? 'power-chip power-chip--ready'
                        : 'power-chip'
                  }
                  disabled={held === null}
                  title={`${def.persona} — ${def.description}`}
                  onClick={() => {
                    if (held === null) return
                    const check = canActivate(order.length, assignments, journal, {
                      power: held,
                      actor: i,
                    })
                    if (!check.ok) {
                      toast(check.reason)
                      return
                    }
                    if (POWER_BY_ID[held].param === 'rien') activatePower({ power: held, actor: i })
                    else setPowerDialog(i)
                  }}
                >
                  <span className="power-chip__emoji" aria-hidden="true">
                    {def.emoji}
                  </span>
                  <span className="power-chip__who">{player?.name}</span>
                  <span className="power-chip__title">{held === null ? 'utilisé' : def.title}</span>
                </button>
              )
            })}
          </div>
        )}

        {powersActive &&
          powerDialog !== null &&
          assignments !== null &&
          powersReplay !== null &&
          (() => {
            const actor = powerDialog
            const held = powersReplay.holders[actor]
            if (held === null) return null
            const def = POWER_BY_ID[held]
            const copiables = [
              ...new Set(
                powersReplay.usedPowers.filter((u) => u.power !== 'copie').map((u) => u.power),
              ),
            ]
            return (
              <section className="power-dialog">
                <p className="power-dialog__title">
                  {def.emoji} {def.title}
                </p>
                <p className="power-dialog__desc">{def.description}</p>
                <div className="chips">
                  {def.param === 'cible' &&
                    order.map(
                      (pid, t) =>
                        t !== actor && (
                          <button
                            key={pid}
                            type="button"
                            className="chip"
                            onClick={() => activatePower({ power: held, actor, target: t })}
                          >
                            {players.find((p) => p.id === pid)?.name}
                          </button>
                        ),
                    )}
                  {def.param === 'secteur' &&
                    SECTORS.map((sector) => (
                      <button
                        key={sector}
                        type="button"
                        className="chip"
                        onClick={() => activatePower({ power: held, actor, sector })}
                      >
                        {sector}
                      </button>
                    ))}
                  {def.param === 'vote' && (
                    <>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => activatePower({ power: held, actor, outcome: 'normal' })}
                      >
                        Vote : rien ne change
                      </button>
                      <button
                        type="button"
                        className="chip"
                        onClick={() =>
                          activatePower({ power: held, actor, outcome: 'triples-double' })
                        }
                      >
                        Vote : triples valent double
                      </button>
                    </>
                  )}
                  {def.param === 'pouvoir' &&
                    copiables.map((powerId) => (
                      <button
                        key={powerId}
                        type="button"
                        className="chip"
                        onClick={() => activatePower({ power: held, actor, copied: powerId })}
                      >
                        {POWER_BY_ID[powerId].emoji} {POWER_BY_ID[powerId].title}
                      </button>
                    ))}
                  {def.param === 'virage' &&
                    (() => {
                      const turn = [...powersReplay.turns]
                        .reverse()
                        .find(
                          (t) =>
                            t.player === actor &&
                            t.darts.length >= t.size &&
                            t.darts.every((x) => x !== null),
                        )
                      if (!turn) return null
                      return virageOptions(turn).map(({ slot, dart }) => (
                        <button
                          key={`${slot}-${dart.sector}-${dart.mult}`}
                          type="button"
                          className="chip"
                          onClick={() => activatePower({ power: held, actor, slot, dart })}
                        >
                          {dartLabel(turn.darts[slot]!)} → {dartLabel(dart)}
                        </button>
                      ))
                    })()}
                </div>
                <button type="button" className="button-ghost" onClick={() => setPowerDialog(null)}>
                  Fermer
                </button>
              </section>
            )
          })()}

        <DartInput
          board={boardRef}
          volley={
            activeTurn
              ? activeTurn.darts
              : Array.from({ length: slotCount }, (_, i) => currentVolley[i] ?? null)
          }
          lastVolley={previousVolley}
          thrower={currentPlayerIndex}
          skins={skins}
          ghost={ghostDarts}
          onThrow={throwDart}
          onUndo={undo}
          undoDisabled={
            powersActive
              ? journal.length === 0
              : gameMode === '301'
                ? currentVolley.length === 0
                : thrownCount === 0
          }
        />
      </div>
      {momentOverlay}
      {clinDoeil}
      {sacre}
      {entree}
    </>
  )
}
