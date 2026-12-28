'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardHandle } from '@/components/Board3D'
import { Butin, type Loot } from '@/components/Butin'
import { DartInput, preloadBoard } from '@/components/DartInput'
import { useDialog } from '@/components/Dialog'
import { EggCard } from '@/components/EggCard'
import { Entree } from '@/components/Entree'
import { LastVolley } from '@/components/LastVolley'
import { NearestTrophies } from '@/components/NearestTrophies'
import { RollingNumber } from '@/components/RollingNumber'
import { Sacre } from '@/components/Sacre'
import { SetupNotice } from '@/components/SetupNotice'
import { SoundToggle } from '@/components/SoundToggle'
import { useToast } from '@/components/Toaster'
import { TurnGameScorer } from '@/components/TurnGameScorer'
import { type Honour, Unlocks } from '@/components/Unlocks'
import { isBirthday, MOOD_GREETING, moodOf } from '@/lib/calendar'
import { type Collection, collectionOf } from '@/lib/collection'
import { skinOf, stockSkin } from '@/lib/dartSkins'
import { fireConfetti, vibrate } from '@/lib/effects'
import { type Egg, eggFor, standing } from '@/lib/eggs'
import {
  otherSide,
  PLAYERS_PER_MATCH,
  POINTS_OPTIONS,
  SIDE_LABEL,
  type Side,
  TARGET_SCORE,
  teamPlayers,
} from '@/lib/fletanque'
import { gameLabel, isTurnGame, TURN_GAME_IDS, TURN_GAMES } from '@/lib/gameCatalog'
import {
  GHOST_ID,
  type Ghost,
  type GhostOption,
  gapCall,
  ghostOptions,
  summonGhost,
} from '@/lib/ghost'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { useLiveMatchPublisher } from '@/lib/liveMatch'
import { teamSpeech } from '@/lib/match/fletanqueGame'
import {
  type Change,
  type MatchInProgress,
  markEgg,
  openingOf,
  parseMatch,
  play,
  readMatch,
  rematch,
  startMatch,
  type TournamentMatch,
  toEntries,
  toLive,
  undo as undoLast,
} from '@/lib/match/inProgress'
import { IN_PROGRESS_KEY } from '@/lib/matchInProgress'
import { playerFigures } from '@/lib/playerFigures'
import { POWER_BY_ID, type PowerEvent } from '@/lib/powers'
import { FLIGHT_MS } from '@/lib/realBoard'
import { BARE, gearOf, givenTo, type Outfit, titleOf, unclaimed, wallOf } from '@/lib/rewards'
import { type Dart, dartLabel, dartValue, PERFECT_VOLLEY, sessionTotal } from '@/lib/scoring'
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
import { badgesOf, lineUp, type PlayerRecord, unlockedBy } from '@/lib/unlocks'
import { type Award, type GameMode, monthKey, type PlayerRow } from '@/lib/useLeague'
import { useMatchCareers } from '@/lib/useMatchCareers'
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

/** Le temps laissé au réseau pour dire quels trophées la partie a débloqués. */
const UNLOCKS_MAX_MS = 5000

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Ce qu'une partie enregistrée rapporte, à montrer avant de passer à la suite. */
interface Spoils {
  honours: Honour[]
  loots: Loot[]
  /** Trophées gagnés que la cérémonie ne montre pas. */
  more: number
  then: AfterSave
}

/** Une fois la partie enregistrée : quitter l'écran de jeu, ou relancer la même. */
type AfterSave = 'leave' | 'rematch'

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

export default function TirerPage() {
  const router = useRouter()
  const toast = useToast()
  const ask = useDialog()
  const { players, stats, punchlines, loading, error, configured, saveSessions, award } =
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

  // Les réglages de la prochaine partie.
  const [gameMode, setGameMode] = useState<GameMode>('volees')
  const [order, setOrder] = useState<string[]>([])
  const [powersEnabled, setPowersEnabled] = useState(false)
  const [fixture, setFixture] = useState<TournamentMatch | null>(null)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  /** Le fantôme qu'on est en train d'aller chercher. */
  const [summoning, setSummoning] = useState<GhostOption['kind'] | null>(null)

  /** La partie en cours, null tant qu'on n'a rien lancé. */
  const [match, setMatch] = useState<MatchInProgress | null>(null)
  const view = useMemo(() => match && readMatch(match), [match])
  /** Le journal à jour, pour savoir si une annonce en attente a encore lieu d'être. */
  const journalRef = useRef<MatchInProgress['journal'] | null>(null)
  const commit = useCallback((next: MatchInProgress | null) => {
    journalRef.current = next?.journal ?? null
    setMatch(next)
  }, [])

  const [saving, setSaving] = useState(false)
  /** La partie à l'écran est enregistrée, ou en train de l'être : une seule fois. */
  const savedRef = useRef(false)
  /** L'enregistrement en cours est suivi d'une revanche. */
  const [pendingRematch, setPendingRematch] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** Ce que la partie enregistrée a rapporté : les médailles, puis le butin de chacun. */
  const [spoils, setSpoils] = useState<Spoils | null>(null)
  const { careers, wait: careersOf } = useMatchCareers(match, view?.finished ?? false)
  const [moment, setMoment] = useState<Moment | null>(null)
  const [wink, setWink] = useState<Wink | null>(null)
  /** Le sacre ne se joue qu'après un coup tiré ici, pas au retour sur une partie déjà finie. */
  const [ceremony, setCeremony] = useState<'off' | 'armed' | 'done'>('off')
  const boardRef = useRef<BoardHandle>(null)
  /** Rang du joueur dont le mini-dialogue de pouvoir est ouvert. */
  const [powerDialog, setPowerDialog] = useState<number | null>(null)
  /** Équipe désignée au décompte, en attente de ses points. */
  const [menePick, setMenePick] = useState<Side | null>(null)

  /** Remet à neuf tout ce qui entoure une partie, avant la suivante ou en la quittant. */
  const clearStage = useCallback(() => {
    entranceRef.current += 1
    setEntrance(null)
    setSaveError(null)
    setPowerDialog(null)
    setMenePick(null)
    setMoment(null)
    setWink(null)
    setCeremony('off')
  }, [])

  /** Quitte la partie, enregistrée ou non : il n'en reste rien sur cet appareil. */
  const closeMatch = useCallback(() => {
    localStorage.removeItem(IN_PROGRESS_KEY)
    stopLive()
    commit(null)
    setFixture(null)
    clearStage()
  }, [stopLive, commit, clearStage])

  useEffect(preloadBoard, [])

  // Reprend une partie interrompue (changement d'onglet, rechargement).
  useEffect(() => {
    const stored = parseMatch(localStorage.getItem(IN_PROGRESS_KEY))
    if (stored) {
      commit(stored)
      setGameMode(stored.game)
      setOrder(stored.order)
      setPowersEnabled(stored.draw.powers !== undefined)
      setGhost(stored.ghost)
      return
    }
    localStorage.removeItem(IN_PROGRESS_KEY)
    // Sinon, une rencontre de tournoi peut arriver toute réglée par l'URL.
    const fromUrl = tournamentFromUrl()
    if (fromUrl) {
      setGameMode(fromUrl.mode)
      setOrder(fromUrl.order)
      setPowersEnabled(false)
      setFixture(fromUrl.link)
    }
  }, [commit])

  // Sauvegarde locale de la partie en cours + diffusion en direct.
  useEffect(() => {
    // Enregistrée, la partie ne doit plus revenir : elle le serait deux fois.
    if (match === null || savedRef.current) return
    localStorage.setItem(IN_PROGRESS_KEY, JSON.stringify(match))
    publish(
      toLive(
        match,
        match.order.map((id) => {
          const player = players.find((p) => p.id === id)
          return { name: player?.name ?? '?', nickname: player?.nickname ?? null }
        }),
      ),
    )
  }, [match, players, publish])

  // Un joueur supprimé entre-temps : la partie ne pourrait plus s'enregistrer.
  useEffect(() => {
    if (match === null || loading || error) return
    if (match.order.every((id) => players.some((p) => p.id === id))) return
    closeMatch()
    setOrder([])
    toast('Partie abandonnée : un de ses joueurs vient d’être supprimé.')
  }, [match, loading, error, players, closeMatch, toast])

  const bestByPlayer = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of stats) {
      map.set(s.player_id, Math.max(map.get(s.player_id) ?? 0, s.best_total))
    }
    return map
  }, [stats])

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

  // --- La partie, vue par ses joueurs ---

  const lineup = match?.order ?? order
  const playerAt = (rank: number) => players.find((p) => p.id === lineup[rank])
  const nameAt = (rank: number) => playerAt(rank)?.name ?? '?'
  const teamRoster = (side: Side) => teamPlayers(side).map(nameAt).join(' & ')
  const skins = lineup.map((_, i) => skinOf(playerAt(i), i))
  const gears = lineup.map((_, i) => gearOf(playerAt(i)))
  const outfits = skins.map((skin, i): Outfit => {
    const { board, impact } = gears[i]
    return { skin, board, impact }
  })
  const rival = match?.ghost ?? null
  const ghostSkin =
    rival &&
    skinOf(
      players.find((p) => p.id === rival.playerId),
      GHOST_RANK,
    )
  /** Le défi classé : ni pouvoirs, ni autre jeu. */
  const ranked = match?.game === 'volees' && match.draw.powers === undefined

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

  /** Le fantôme choisi, s'il vaut pour ces réglages : un défi classé, joué seul par celui qui l'a appelé. */
  const foe =
    order.length === 1 && order[0] === ghost?.challenger && gameMode === 'volees' && !powersEnabled
      ? ghost
      : null

  async function callGhost(option: GhostOption) {
    const challenger = order[0]
    const name = players.find((p) => p.id === option.playerId)?.name ?? '?'
    setSummoning(option.kind)
    const found = await summonGhost(option, challenger, name)
    setSummoning(null)
    if (found) setGhost(found)
    else toast('Ce fantôme ne répond pas. Vérifiez la connexion, puis réessayez.')
  }

  /** Met une partie neuve en piste : le tirage, puis l'entrée du premier joueur. */
  function launch(next: MatchInProgress) {
    savedRef.current = false
    clearStage()
    commit(next)
    setOrder(next.order)
    setGhost(next.ghost)
    const lined = next.order.map((id) => players.find((p) => p.id === id))
    const { reveals, lead } = openingOf(
      next,
      lined.map((player) => player?.name ?? '?'),
    )
    for (const reveal of reveals) toast(reveal)
    const { thrower } = readMatch(next)
    announce({
      lead,
      entrance: entranceOf(lined[thrower], thrower),
      relay: relayText(lined[thrower], true),
      opening: true,
    })
  }

  function start() {
    const next = startMatch({
      game: gameMode,
      order,
      powers: powersEnabled,
      tournament: fixture,
      ghost: foe,
    })
    if (next) launch(next)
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

  /** La volée mérite-t-elle un clin d'œil ? Le joue, et dit s'il a tenu lieu de commentaire. */
  async function winkAt(
    { id, order: line, game, eggs }: MatchInProgress,
    closed: NonNullable<Change['closed']>,
  ): Promise<boolean> {
    const player = players.find((p) => p.id === line[closed.player])
    if (!player) return false
    const egg = eggFor(
      {
        volley: closed.darts,
        player: player.name,
        matchId: id,
        index: closed.round,
        last: closed.last,
        total: game === 'volees' ? closed.totals[closed.player] : null,
        previous: closed.previous && line.length > 1 ? sessionTotal(closed.previous) : null,
        ...standing(closed.totals, closed.player, closed.before),
      },
      new Set(eggs),
    )
    if (!egg) return false
    setMatch((current) => current && markEgg(current, egg.id))
    const speech = await new Promise<Promise<void> | null>((finish) => {
      setWink({ egg, name: player.name, finish })
    })
    setWink(null)
    if (speech) await Promise.race([speech, wait(CALL_MAX_MS)])
    return true
  }

  /**
   * Raconte ce qu'une fléchette vient de changer : la fête ou le clin d'œil
   * qu'elle mérite, le commentaire de la volée, puis l'appel du suivant.
   */
  async function narrate(dart: Dart, after: MatchInProgress, change: Change) {
    const { closed, next, note, special, finished } = change
    const line = after.order.map((id) => players.find((p) => p.id === id))
    const actor = line[change.actor]
    // Un coup qui finit la partie sur-le-champ mérite son ralenti ; la parole est au sacre.
    if (special) {
      void celebrate(dart, { title: special, name: actor?.name ?? '?', call: special }, true)
      return
    }
    const story = note
      ? note.text
          .replace('{lanceur}', stageName(actor))
          .replace('{cible}', note.target !== undefined ? stageName(line[note.target]) : '')
      : ''
    if (!closed) {
      if (story) announce({ lead: story })
      return
    }

    const commented = !isTurnGame(after.game) && !closed.busted
    const best = actor && bestByPlayer.get(actor.id)
    const total = closed.totals[closed.player]
    // Une toute première partie est forcément un record : on ne la rejoue pas.
    const record =
      closed.last && ranked && best !== undefined && total > best
        ? { title: `Record : ${total}`, call: `Nouveau record pour ${stageName(actor)} !` }
        : null
    const feat =
      commented && closed.total === PERFECT_VOLLEY
        ? { title: '180 !', call: 'Cent quatre-vingts !' }
        : record
    let winked = false
    if (feat && actor) await celebrate(dart, { ...feat, name: actor.name })
    else if (!closed.busted) winked = await winkAt(after, closed)
    // Une fléchette, une annulation ou un abandon entre-temps : plus rien à annoncer.
    if (journalRef.current !== after.journal) return

    const comment = () => {
      const text = winked ? null : volleyComment(closed.total, punchlines)
      // Le commentaire s'affiche pendant que l'annonceur le dit ; son coupé,
      // c'est announce qui l'écrit, relais compris.
      if (text && soundsEnabled()) toast(text)
      return text ?? ''
    }
    if (finished || !next) {
      // Fin de partie : la parole est au sacre, sauf seul, où personne ne gagne.
      const unopposed = ranked && line.length === 1 && !after.ghost
      if (unopposed && !feat && !winked) announce({ lead: comment() })
      return
    }

    const alone = line.length === 1
    const lead = closed.busted
      ? 'Bust ! La volée est annulée.'
      : commented
        ? comment()
        : [story, alone ? null : next.round].filter(Boolean).join(' ')
    const relay = alone ? '' : relayText(line[next.player], next.firstTurn)
    const gap = readMatch(after).ghost?.gap
    announce({
      lead,
      entrance: relay && next.firstTurn ? entranceOf(line[next.player], next.player) : null,
      relay: gap === undefined ? [relay, next.call].filter(Boolean).join(' ') : gapCall(gap),
      read: winked,
    })
  }

  function throwDart(dart: Dart) {
    if (match === null) return
    dropEntrance()
    const result = play(match, { kind: 'dart', dart })
    if (!result.ok) return
    hitFeedback(dart)
    commit(result.next)
    setCeremony('armed')
    void narrate(dart, result.next, result.change)
  }

  /** Active un pouvoir (après validation) et l'annonce. */
  function activatePower(event: Omit<PowerEvent, 'kind'>) {
    if (match === null) return
    const result = play(match, { kind: 'power', ...event })
    if (!result.ok) {
      toast(result.reason)
      return
    }
    commit(result.next)
    setCeremony('armed')
    setPowerDialog(null)
    const target = event.target !== undefined ? playerAt(event.target) : null
    announce({
      lead: `${stageName(playerAt(event.actor))} dégaine ${POWER_BY_ID[event.power].title} !${
        target ? ` ${stageName(target)}, tiens-toi prêt.` : ''
      }`,
    })
  }

  /** Clôt la mène : `points` fléchettes devant pour `holder`, ou null/0 pour une mène nulle. */
  function closeMene(holder: Side | null, points: number) {
    if (match === null) return
    dropEntrance()
    const result = play(match, { kind: 'mene', holder, points })
    if (!result.ok) return
    commit(result.next)
    setMenePick(null)
    setCeremony('armed')
    vibrate([40, 60, 40])
    const after = readMatch(result.next)
    if (after.finished || !after.fletanque) return // la parole est au sacre
    const { scores, opener } = after.fletanque
    announce({
      lead:
        holder !== null && points > 0
          ? `${teamSpeech(holder)} marque ${points} point${points > 1 ? 's' : ''} ! ${
              scores[0]
            } à ${scores[1]}. ${teamSpeech(opener)} ouvre la mène suivante.`
          : `Mène nulle, personne ne marque. ${teamSpeech(opener)} rouvre la mène.`,
    })
  }

  function undo() {
    dropEntrance()
    if (menePick !== null) {
      setMenePick(null)
      return
    }
    if (match === null) return
    setSaveError(null)
    commit(undoLast(match))
  }

  /**
   * Abandon avec garde-fou : rien à perdre tant que rien n'est saisi ; une
   * partie terminée mais pas enregistrée mérite un avertissement appuyé.
   */
  async function abandon() {
    if (view?.canUndo) {
      const answer = await ask(
        view.finished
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
    closeMatch()
  }

  /**
   * Enregistre la partie, puis quitte l'écran de jeu ou, en revanche,
   * relance aussitôt le même jeu avec les mêmes joueurs.
   */
  async function save(then: AfterSave = 'leave') {
    // Verrou anti double-clic : une partie ne s'enregistre qu'une fois.
    if (match === null || saving || savedRef.current) return
    savedRef.current = true
    setSaving(true)
    setPendingRematch(then === 'rematch')
    const { tournament } = match
    const err = await saveSessions(
      toEntries(match),
      match.id,
      match.game,
      tournament && { id: tournament.id, slot: tournament.slot },
    )
    if (err) {
      setSaving(false)
      savedRef.current = false
      setSaveError(err)
      return
    }
    localStorage.removeItem(IN_PROGRESS_KEY)
    // Un trophée manqué à l'écran reste dans la vitrine : la suite n'attend pas le réseau.
    const records = await Promise.race([
      careersOf(match).catch(() => []),
      wait(UNLOCKS_MAX_MS).then((): PlayerRecord[] => []),
    ])
    const unlocks = records.flatMap((record) =>
      unlockedBy(match, record).map((badge) => ({ playerId: record.playerId, badge })),
    )
    setSaving(false)
    const honours = lineUp(unlocks).flatMap(({ playerId, badge }): Honour[] => {
      const player = players.find((p) => p.id === playerId)
      if (!player) return []
      const skin = skinOf(player, match.order.indexOf(playerId))
      return [{ playerId, name: player.name, skin, badge }]
    })
    const loots = share(match, records, honours)
    const more = unlocks.length - honours.length
    if (honours.length + loots.length > 0) setSpoils({ honours, loots, more, then })
    else leave(match, then)
  }

  /**
   * Remet à chacun les récompenses que sa collection vient d'ouvrir, et rend ce
   * qu'il y a à montrer. Au tout premier passage, c'est le rattrapage : tout ce
   * que ses anciens trophées lui valaient déjà.
   */
  function share(match: MatchInProgress, records: PlayerRecord[], honours: Honour[]): Loot[] {
    const awards: Award[] = []
    let plaques = wallOf(players).length
    const loots = records.flatMap((record): Loot[] => {
      const player = players.find(({ id }) => id === record.playerId)
      // La colonne n'existe qu'une fois la migration v16 passée.
      if (!player || !('rewards' in player)) return []
      const own: Collection = collectionOf(badgesOf(record))
      const given = givenTo(player)
      const won = unclaimed(own, given)
      const legend = own.percent >= 100 && !player.legend_at
      if (won.length === 0 && !legend) return []
      awards.push({
        playerId: player.id,
        rewards: [...given, ...won.map(({ key }) => key)],
        legend,
      })
      // Un lot déjà annoncé avec sa médaille ne se répète pas.
      const announced = new Set(
        honours.filter(({ playerId }) => playerId === player.id).map(({ badge }) => badge.id),
      )
      const rewards = won.filter(({ by }) => !('badge' in by && announced.has(by.badge)))
      if (rewards.length === 0 && !legend) return []
      if (legend) plaques += 1
      return [
        {
          playerId: player.id,
          name: player.name,
          skin: skinOf(player, match.order.indexOf(player.id)),
          rewards,
          percent: own.percent,
          catchUp: player.rewards === null,
          plaque: legend ? plaques : null,
        },
      ]
    })
    // Sans réseau, rien n'est perdu : la prochaine partie les remettra.
    if (awards.length > 0) void award(awards)
    return loots
  }

  /** La partie est enregistrée et fêtée : on relance, ou on va voir le classement. */
  function leave(match: MatchInProgress, then: AfterSave, more = 0) {
    const { tournament } = match
    const extra =
      more > 0
        ? `, et ${more} autre${more > 1 ? 's' : ''} trophée${more > 1 ? 's' : ''} en vitrine`
        : ''
    setSpoils(null)
    closeMatch()
    if (then === 'rematch') {
      toast(`Partie enregistrée${extra} — revanche !`, 'success')
      launch(rematch(match))
      return
    }
    toast(
      extra ? `Partie enregistrée${extra}` : 'Partie enregistrée — le classement est à jour',
      'success',
    )
    // Une rencontre de tournoi ramène au tournoi ; hors classement (301,
    // flétanque, pouvoirs…), direction l'historique plutôt que le tableau.
    router.push(tournament ? '/tournois' : ranked ? '/' : '/historique')
  }

  if (spoils !== null && match !== null) {
    const { honours, loots, more, then } = spoils
    if (honours.length > 0) {
      return (
        <Unlocks
          honours={honours}
          onDone={() =>
            loots.length > 0 ? setSpoils({ ...spoils, honours: [] }) : leave(match, then, more)
          }
        />
      )
    }
    return <Butin loots={loots} onDone={() => leave(match, then, more)} />
  }

  const entree = entrance !== null && view !== null && (
    <Entree
      key={entrance.player.id}
      name={entrance.player.name}
      nickname={entrance.player.nickname}
      title={titleOf(entrance.player)}
      skin={skinOf(entrance.player, entrance.rank)}
      gear={gearOf(entrance.player)}
      game={view.label}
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
  if (match === null && fixture !== null) {
    const [first, second] = [playerAt(0), playerAt(1)]
    return (
      <div className="stack">
        <section className="fixture">
          <p className="fixture__stage">
            Tournoi · {fixture.label} · {gameLabel(gameMode)}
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
            setFixture(null)
            setOrder([])
          }}
        >
          Retour au tournoi
        </Link>
      </div>
    )
  }

  if (match === null || view === null) {
    const turnGame = isTurnGame(gameMode) ? gameMode : null
    // Le bouton dit ce qui manque plutôt que de rester grisé sans explication.
    const needed =
      gameMode === 'fletanque'
        ? PLAYERS_PER_MATCH
        : turnGame !== null
          ? TURN_GAMES[turnGame].minPlayers
          : 1
    const missing = needed - order.length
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

  /** Au défi, avec ou sans pouvoirs, le total suffit à dire qui gagne : pas de trophée. */
  const challenge = match.game === 'volees'

  /** Le classement de la partie, tel que le récapitulatif et le sacre l'affichent. */
  const recap = !view.finished
    ? []
    : view.standings.map(
        ({ players: ranks, ghost: spectral, result, remark, ...line }): RecapLine => {
          if (spectral && rival && ghostSkin) {
            const name = `Fantôme de ${rival.name}`
            return {
              ...line,
              playerId: GHOST_ID,
              rank: GHOST_RANK,
              skin: ghostSkin,
              gear: BARE,
              name,
              people: [name],
              score: result,
              record: false,
              sub: `défi du ${dayFormat.format(new Date(rival.createdAt))}`,
            }
          }
          const people = ranks.map(nameAt)
          if (view.fletanque) {
            const side: Side = ranks[0] === teamPlayers(0)[0] ? 0 : 1
            return {
              ...line,
              playerId: `equipe-${side}`,
              rank: side,
              skin: stockSkin(side),
              gear: ranks.map((rank) => gears[rank]).find(({ crown }) => crown) ?? BARE,
              name: `${SIDE_LABEL[side]} — ${people.join(' & ')}`,
              people,
              score: result,
              record: false,
              sub: remark,
            }
          }
          const [rank] = ranks
          const playerId = match.order[rank]
          return {
            ...line,
            playerId,
            rank,
            skin: skins[rank],
            gear: gears[rank],
            name: people[0],
            people,
            score: result,
            record: ranked && line.total > (bestByPlayer.get(playerId) ?? -1),
            sub: remark,
          }
        },
      )

  /** Ce que l'annonceur dit du vainqueur, et le thème sur lequel il sort. */
  function crowning({ winners }: Verdict): { call: string; signature: string | null } {
    if (rival) {
      const player = playerAt(0)
      const spectre = `le fantôme de ${rival.name}`
      if (winners.length > 1)
        return { call: `Égalité entre ${stageName(player)} et ${spectre} !`, signature: null }
      return winners[0].playerId === GHOST_ID
        ? { call: `Le fantôme de ${rival.name} l’emporte !`, signature: null }
        : {
            call: `${stageName(player)} bat ${rival.kind === 'record' ? 'son propre fantôme' : spectre} !`,
            signature: signatureOf(player),
          }
    }
    const champions = winners.flatMap(({ rank }) =>
      view?.fletanque ? teamPlayers(rank as Side).map(playerAt) : [playerAt(rank)],
    )
    const names = champions.map(stageName).join(' et ')
    const prize = challenge
      ? 'la partie'
      : view?.fletanque
        ? `la flétanque, ${winners[0].score}`
        : `le ${view?.label}`
    if (winners.length > 1) return { call: `Égalité entre ${names} !`, signature: null }
    return {
      call: `${names} ${champions.length > 1 ? 'remportent' : 'remporte'} ${prize} !`,
      signature: champions.map(signatureOf).find((url) => url !== null) ?? null,
    }
  }

  const outcome = verdictOf(recap)
  // Contre un fantôme, on joue seul : personne n'est dernier.
  const verdict = outcome && (rival ? { ...outcome, last: [] } : outcome)
  // Tant que la fête dure, l'écran de partie reste en place derrière elle.
  const applauding = moment !== null || wink !== null
  const celebrating = ceremony === 'armed' && (applauding || verdict !== null)
  const sacre = view.finished && celebrating && !applauding && verdict !== null && (
    <Sacre
      verdict={verdict}
      game={view.label}
      {...crowning(verdict)}
      pique={flopLine(match.id, punchlines)}
      board={boardRef}
      onDone={() => setCeremony('done')}
    />
  )

  if (view.finished && !celebrating) {
    return (
      <div className="stack">
        <section>
          <h2 className="section-title">
            {ranked ? 'Fin de partie' : `Fin de partie — ${view.label}`}
          </h2>
          <div className="recap">
            {recap.map((line) => (
              <div
                key={line.playerId}
                className={
                  line.record || (line.won && !challenge)
                    ? 'recap__row recap__row--record'
                    : 'recap__row'
                }
              >
                <span className="recap__name">
                  {line.won && !challenge && '🏆 '}
                  {line.name}
                </span>
                {line.record && <span className="recap__badge">Nouveau record</span>}
                {line.sub && (challenge || !line.won) && (
                  <span className="recap__badge">{line.sub}</span>
                )}
                <RollingNumber className="recap__total" value={line.total} from={0} />
              </div>
            ))}
          </div>
        </section>
        {view.fletanque && (
          <section>
            <h2 className="section-title">Les mènes</h2>
            <div className="match-detail__volleys">
              {view.fletanque.menes.map((mene, i) => (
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
        {careers && (
          <NearestTrophies
            careers={careers}
            nameOf={(id) => players.find((p) => p.id === id)?.name ?? '?'}
          />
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
        {match.tournament === null && (
          <button
            type="button"
            className="button-secondary"
            disabled={saving}
            onClick={() => void save('rematch')}
          >
            {saving && pendingRematch ? 'Enregistrement…' : 'Enregistrer et lancer la revanche'}
          </button>
        )}
        <button type="button" className="button-ghost" disabled={saving} onClick={undo}>
          Corriger la dernière saisie
        </button>
        <button type="button" className="button-ghost" onClick={() => void abandon()}>
          Abandonner la partie
        </button>
      </div>
    )
  }

  if (isTurnGame(match.game)) {
    return (
      <>
        <TurnGameScorer
          view={view}
          names={match.order.map((_, i) => nameAt(i))}
          outfits={outfits}
          gears={gears}
          onThrow={throwDart}
          onUndo={undo}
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

  // Flétanque : pas de clavier de saisie — les quatre joueurs tirent toute
  // leur main, puis désignent l'équipe qui prend la mène et ses points.
  if (view.fletanque) {
    const { opener, scores } = view.fletanque

    return (
      <>
        <div className="scorer">
          <div className="scorer__status">
            <div>
              <p className="scorer__volley">{view.roundLabel}</p>
              <p className="scorer__thrower" key={opener}>
                {SIDE_LABEL[opener]} ouvre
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
                    {opener === side && <em className="flet-team__point"> · ouvre</em>}
                  </span>
                  <RollingNumber className="flet-team__score" value={scores[side]} />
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
              disabled={menePick === null && !view.canUndo}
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

  const thrower = playerAt(view.thrower)
  const gap = view.ghost?.gap ?? 0
  // Le mini-dialogue se ferme de lui-même si son pouvoir n'est plus en main.
  const held = powerDialog !== null ? view.powers?.[powerDialog] : null
  const hand = held && !held.used ? held : null

  return (
    <>
      <div className="scorer">
        <div className="scorer__status">
          <div>
            <p className="scorer__volley">{view.roundLabel}</p>
            <p className="scorer__thrower" key={thrower?.id}>
              {thrower?.name}
              {view.pendingSlot !== null && <em> relance !</em>}
            </p>
          </div>
          <div className="scorer__actions">
            <SoundToggle />
            <button type="button" className="button-ghost" onClick={() => void abandon()}>
              Abandonner
            </button>
          </div>
        </div>

        {view.checkout !== null && (
          <p className="checkout" aria-live="polite">
            <span className="checkout__label">Finish</span>
            {view.checkout.map((dart, i) => (
              <span key={i} className="checkout__dart">
                {dartLabel(dart)}
              </span>
            ))}
          </p>
        )}

        <div className="scorer__slots">
          {view.slots.map((dart, i) => {
            return (
              <div key={i} className={dart ? 'slot slot--filled' : 'slot'}>
                <span className="slot__index">{i + 1}</span>
                {dart ? (
                  <>
                    <span className="slot__label">{dartLabel(dart)}</span>
                    <span className="slot__value">{dartValue(dart)}</span>
                  </>
                ) : (
                  <span className="slot__empty">{i === view.pendingSlot ? 'Relance' : ''}</span>
                )}
              </div>
            )
          })}
        </div>

        {view.lastVolley && match.order.length > 1 && (
          <LastVolley name={nameAt(view.lastVolley.player)} darts={view.lastVolley.darts} />
        )}

        <ol className="scoreboard" aria-label={match.game === '301' ? 'Points restants' : 'Scores'}>
          {view.lines.map((line, i) => {
            return (
              <li
                key={match.order[i]}
                className={
                  i === view.thrower ? 'scoreboard__row scoreboard__row--active' : 'scoreboard__row'
                }
                aria-current={i === view.thrower ? 'step' : undefined}
              >
                <span className="scoreboard__name">{nameAt(i)}</span>
                <RollingNumber className="scoreboard__score" value={line.counter ?? line.total} />
              </li>
            )
          })}
          {rival && view.ghost && (
            <li className="scoreboard__row scoreboard__row--ghost">
              <span className="scoreboard__who">
                <span className="scoreboard__name">Fantôme de {rival.name}</span>
                <span className="scoreboard__detail">
                  {rival.total} points le {dayFormat.format(new Date(rival.createdAt))}
                </span>
              </span>
              <RollingNumber className="scoreboard__score" value={view.ghost.total} />
            </li>
          )}
        </ol>

        {view.ghost && view.canUndo && (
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

        {view.powers && (
          <div className="powers-bar">
            {view.powers.map(({ power, used, refusal }, i) => {
              const def = POWER_BY_ID[power]
              const playerId = match.order[i]
              return (
                <button
                  key={playerId}
                  type="button"
                  className={
                    used
                      ? 'power-chip power-chip--used'
                      : refusal === null
                        ? 'power-chip power-chip--ready'
                        : 'power-chip'
                  }
                  disabled={used}
                  title={`${def.persona} — ${def.description}`}
                  onClick={() => {
                    if (refusal !== null) toast(refusal)
                    else if (def.param === 'rien') activatePower({ power, actor: i })
                    else setPowerDialog(i)
                  }}
                >
                  <span className="power-chip__emoji" aria-hidden="true">
                    {def.emoji}
                  </span>
                  <span className="power-chip__who">{nameAt(i)}</span>
                  <span className="power-chip__title">{used ? 'utilisé' : def.title}</span>
                </button>
              )
            })}
          </div>
        )}

        {hand &&
          powerDialog !== null &&
          (() => {
            const actor = powerDialog
            const held = hand.power
            const def = POWER_BY_ID[held]
            return (
              <section className="power-dialog">
                <p className="power-dialog__title">
                  {def.emoji} {def.title}
                </p>
                <p className="power-dialog__desc">{def.description}</p>
                <div className="chips">
                  {def.param === 'cible' &&
                    match.order.map(
                      (pid, t) =>
                        t !== actor && (
                          <button
                            key={pid}
                            type="button"
                            className="chip"
                            onClick={() => activatePower({ power: held, actor, target: t })}
                          >
                            {nameAt(t)}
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
                    hand.copyable.map((powerId) => (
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
                    hand.shifts.map(({ slot, from, dart }) => (
                      <button
                        key={`${slot}-${dart.sector}-${dart.mult}`}
                        type="button"
                        className="chip"
                        onClick={() => activatePower({ power: held, actor, slot, dart })}
                      >
                        {dartLabel(from)} → {dartLabel(dart)}
                      </button>
                    ))}
                </div>
                <button type="button" className="button-ghost" onClick={() => setPowerDialog(null)}>
                  Fermer
                </button>
              </section>
            )
          })()}

        <DartInput
          board={boardRef}
          volley={view.slots}
          lastVolley={view.lastVolley}
          thrower={view.thrower}
          outfits={outfits}
          gears={gears}
          ghost={
            view.ghost &&
            ghostSkin && {
              volley: view.ghost.volley,
              last: view.ghost.lastVolley,
              skin: ghostSkin,
            }
          }
          onThrow={throwDart}
          onUndo={undo}
          undoDisabled={!view.canUndo}
        />
      </div>
      {momentOverlay}
      {clinDoeil}
      {sacre}
      {entree}
    </>
  )
}
