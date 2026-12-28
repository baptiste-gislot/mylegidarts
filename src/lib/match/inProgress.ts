// La partie en cours : tout ce qu'il faut pour la jouer, l'annuler, la
// reprendre après un rechargement, la diffuser et l'enregistrer, quel que soit
// le jeu. C'est une donnée simple, à garder telle quelle ; son journal fait
// foi, tout le reste s'en déduit. Annuler = retirer le dernier événement.

import { spokenCheckout, suggestCheckout } from '../checkout'
import type { ClosedMene, SessionFletanque } from '../fletanque'
import { PLAYERS_PER_MATCH, SIDE_LABEL, teamOf } from '../fletanque'
import { gameLabel, isTurnGame, TURN_GAMES } from '../gameCatalog'
import { type Ghost, ghostGap } from '../ghost'
import { IN_PROGRESS_MAX_AGE_MS } from '../matchInProgress'
import { POWER_BY_ID, type SessionPowers } from '../powers'
import { shuffle } from '../random'
import { DARTS_PER_VOLLEY, type Dart, dartLabel, sessionTotal } from '../scoring'
import type { TurnNote } from '../turnGames'
import type { GameMode, TournamentLink } from '../useLeague'
import { fletanqueGame } from './fletanqueGame'
import { powersGame } from './powersGame'
import { turnGame } from './turnGame'
import type { ClosedVolley, Draw, Game, PlayEvent, Position, Replay } from './types'
import { challengeGame, game301 } from './volleyGames'

/** À changer avec la forme de MatchInProgress : une partie d'avant est alors écartée. */
const VERSION = 1

/** La rencontre de tournoi que joue cette partie. */
export interface TournamentMatch extends TournamentLink {
  /** « Poule A », « Demi-finales »… pour le bandeau. */
  label: string
}

export interface MatchInProgress {
  version: typeof VERSION
  id: string
  startedAt: string
  game: GameMode
  /** Les joueurs, dans l'ordre de passage. */
  order: string[]
  draw: Draw
  journal: PlayEvent[]
  tournament: TournamentMatch | null
  /** La partie passée qu'affronte un joueur seul. */
  ghost: Ghost | null
  /** Les clins d'œil déjà joués : chacun ne sort qu'une fois, même après une annulation. */
  eggs: string[]
}

export interface MatchOptions {
  game: GameMode
  order: string[]
  /** Variante avec pouvoirs du défi 4 volées. */
  powers?: boolean
  tournament?: TournamentMatch | null
  ghost?: Ghost | null
  /** Flétanque : l'ordre donne déjà les équipes, on ne les tire pas. */
  keepTeams?: boolean
  /** Impose tout ou partie du tirage au sort. */
  draw?: Draw
}

/** Une ligne du classement de la partie : un joueur, une équipe ou le fantôme. */
export interface Standing {
  /** Rangs dans l'ordre de passage ; vide pour le fantôme. */
  players: number[]
  ghost: boolean
  total: number
  /** A gagné, seul ou à égalité. Personne tant que la partie n'est pas finie. */
  won: boolean
  result: string
  remark: string | null
}

export interface MatchView extends Position {
  /** Le nom du jeu, ou de sa variante. */
  label: string
  canUndo: boolean
  /** 301 : le finish conseillé avec les fléchettes qui restent. */
  checkout: Dart[] | null
  /** Du vainqueur au dernier. */
  standings: Standing[]
  /** Le fantôme, au même nombre de fléchettes que le joueur. */
  ghost: { volley: Dart[]; lastVolley: Dart[]; total: number; gap: number } | null
}

/** Ce qu'un événement vient de changer : de quoi l'annoncer. */
export interface Change {
  /** Qui a lancé la fléchette ou joué son pouvoir ; en flétanque, le premier de l'équipe qui ouvrait. */
  actor: number
  /** La volée qui vient de s'achever. */
  closed:
    | (ClosedVolley & {
        /** La volée jouée juste avant, quel qu'en soit l'auteur. */
        previous: Dart[] | null
        /** Le score de chacun, volée comprise. */
        totals: number[]
      })
    | null
  mene: ClosedMene | null
  note: TurnNote | null
  /** Un coup qui finit la partie sur-le-champ : « Finish ! », « Shanghai ! ». */
  special: string | null
  finished: boolean
  /** La main passe : qui lance, si c'est sa première volée, et ce qu'il y a à lui dire. */
  next: { player: number; firstTurn: boolean; round: string | null; call: string | null } | null
}

export type Play =
  | { ok: true; next: MatchInProgress; change: Change }
  | { ok: false; reason: string }

/** Une ligne à enregistrer, telle que l'attend saveSessions. */
export interface MatchEntry {
  playerId: string
  darts: Dart[]
  total: number
  won?: boolean
  powers?: SessionPowers
  fletanque?: SessionFletanque
}

/** Le direct : prêt à afficher, sans rien recalculer ni connaître le jeu. */
export interface LiveSummary {
  id: string
  startedAt: string
  finished: boolean
  /** « Volée 2 sur 4 », « 301 · volée 3 »… */
  round: string
  rows: {
    id: string
    /** Une équipe plutôt qu'un joueur. */
    team: boolean
    name: string
    nickname: string | null
    /** Ce que fait cette ligne en ce moment, null si elle attend. */
    active: string | null
    detail: string
    score: string
    power: { emoji: string; title: string; used: boolean } | null
  }[]
}

function gameOf({ game, draw }: Pick<MatchInProgress, 'game' | 'draw'>): Game {
  if (isTurnGame(game)) return turnGame(game)
  if (game === 'fletanque') return fletanqueGame
  if (game === '301') return game301
  return draw.powers ? powersGame : challengeGame
}

const replay = (match: MatchInProgress): Replay =>
  gameOf(match).replay(match.order.length, match.draw, match.journal)

function enoughPlayers(game: GameMode, count: number): boolean {
  if (game === 'fletanque') return count === PLAYERS_PER_MATCH
  return count >= (isTurnGame(game) ? TURN_GAMES[game].minPlayers : 1)
}

/** Lance une partie et tire au sort ce qui doit l'être ; null si le compte de joueurs n'y est pas. */
export function startMatch(options: MatchOptions): MatchInProgress | null {
  const { game, tournament = null, ghost = null } = options
  if (!enoughPlayers(game, options.order.length)) return null
  // En flétanque, les deux premiers de l'ordre de passage forment l'équipe A.
  const order =
    game === 'fletanque' && !options.keepTeams ? shuffle(options.order) : [...options.order]
  const withPowers = game === 'volees' && options.powers === true
  const rules = withPowers ? powersGame : gameOf({ game, draw: {} })
  // Un fantôme ne vaut que pour un défi classé, joué seul par celui qui l'a appelé.
  const haunted =
    game === 'volees' && !withPowers && order.length === 1 && order[0] === ghost?.challenger
  return {
    version: VERSION,
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    game,
    order,
    draw: { ...rules.draw(order.length), ...options.draw },
    journal: [],
    tournament,
    ghost: haunted ? ghost : null,
    eggs: [],
  }
}

/**
 * La revanche : le même jeu avec les mêmes joueurs, un nouveau tirage, et le
 * suivant qui commence. En flétanque, les équipes restent. Son propre fantôme
 * battu, c'est la partie qui vient de finir qu'il faudra battre.
 */
export function rematch(match: MatchInProgress): MatchInProgress {
  const { game, ghost, order } = match
  const [own] = toEntries(match)
  const beaten = ghost?.kind === 'record' && own.total > ghost.total
  return startMatch({
    game,
    order: game === 'fletanque' ? order : [...order.slice(1), order[0]],
    powers: match.draw.powers !== undefined,
    keepTeams: true,
    ghost: beaten
      ? { ...ghost, darts: own.darts, total: own.total, createdAt: match.startedAt }
      : ghost,
  }) as MatchInProgress
}

/** Joue un événement ; refusé, il ne change rien et dit pourquoi. */
export function play(match: MatchInProgress, event: PlayEvent): Play {
  const before = replay(match)
  if (before.finished) return { ok: false, reason: 'La partie est terminée.' }
  const reason = gameOf(match).refusal(match.order.length, match.draw, match.journal, event)
  if (reason !== null) return { ok: false, reason }

  const next = { ...match, journal: [...match.journal, event] }
  const after = replay(next)
  const thrower = after.lines[after.thrower]
  return {
    ok: true,
    next,
    change: {
      actor: event.kind === 'power' ? event.actor : before.thrower,
      closed: after.closed && {
        ...after.closed,
        previous: before.lastVolley?.darts ?? null,
        totals: after.lines.map((line) => line.total),
      },
      mene: after.mene,
      note: after.note,
      special: after.special,
      finished: after.finished,
      next:
        after.closed && !after.finished
          ? {
              player: after.thrower,
              firstTurn: thrower.lastDarts.length === 0,
              round: after.round > before.round ? after.roundCall : null,
              call: after.remaining === null ? null : spokenCheckout(after.remaining),
            }
          : null,
    },
  }
}

/** Retire le dernier événement du journal, même s'il a fini la partie. */
export function undo(match: MatchInProgress): MatchInProgress {
  return { ...match, journal: match.journal.slice(0, -1) }
}

/** Retient qu'un clin d'œil est sorti. */
export function markEgg(match: MatchInProgress, egg: string): MatchInProgress {
  return { ...match, eggs: [...match.eggs, egg] }
}

function standingsOf(match: MatchInProgress, position: Replay): Standing[] {
  const sides = position.sides ?? position.lines.map((_, i) => [i])
  const standings = sides.map((players): Standing => {
    const { total, result, remark } = position.lines[players[0]]
    const won = position.winners?.includes(players[0]) ?? false
    return { players, ghost: false, total, won, result, remark }
  })
  if (match.ghost) {
    const { total } = match.ghost
    standings.push({
      players: [],
      ghost: true,
      total,
      won: false,
      result: `${total} points`,
      remark: null,
    })
  }
  // Au plus gros total : plusieurs à égalité, et un joueur seul ne bat personne.
  if (position.finished && position.winners === null && standings.length > 1) {
    const best = Math.max(...standings.map((line) => line.total))
    for (const line of standings) line.won = line.total === best
  }
  return standings.sort((a, b) => Number(b.won) - Number(a.won) || b.total - a.total)
}

function ghostView(ghost: Ghost, { rows, slots }: Replay): MatchView['ghost'] {
  // Il lance en même temps que le joueur : ses fléchettes se déduisent du
  // nombre de celles déjà saisies, et l'annulation les retire d'elle-même.
  const thrown = rows[0].darts.length
  const start = thrown - slots.filter(Boolean).length
  return {
    volley: ghost.darts.slice(start, thrown),
    lastVolley: ghost.darts.slice(Math.max(0, start - DARTS_PER_VOLLEY), start),
    total: sessionTotal(ghost.darts.slice(0, thrown)),
    gap: ghostGap(ghost, rows[0].darts),
  }
}

/** Où en est la partie : tout ce que l'écran de jeu affiche. */
export function readMatch(match: MatchInProgress): MatchView {
  const position = replay(match)
  return {
    label: match.draw.powers ? 'Pouvoirs' : gameLabel(match.game),
    canUndo: match.journal.length > 0,
    finished: position.finished,
    thrower: position.thrower,
    round: position.round,
    roundLabel: position.roundLabel,
    goal: position.goal,
    slots: position.slots,
    pendingSlot: position.pendingSlot,
    lastVolley: position.lastVolley,
    checkout:
      position.remaining === null
        ? null
        : suggestCheckout(position.remaining, position.slots.filter((slot) => !slot).length),
    lines: position.lines,
    powers: position.powers,
    fletanque: position.fletanque,
    cricket: position.cricket,
    standings: standingsOf(match, position),
    ghost: match.ghost && ghostView(match.ghost, position),
  }
}

/** Le lancement : le tirage à révéler ligne par ligne, puis ce que dit l'annonceur. */
export function openingOf(
  match: MatchInProgress,
  names: string[],
): { reveals: string[]; lead: string } {
  const { ghost } = match
  if (ghost) {
    return {
      reveals: [],
      lead: `Face au fantôme de ${ghost.name} : ${ghost.total} points à battre.`,
    }
  }
  return gameOf(match).opening(match.draw, names)
}

/** Les lignes à enregistrer, une par joueur. */
export function toEntries(match: MatchInProgress): MatchEntry[] {
  const { lines, rows, winners } = replay(match)
  return match.order.map((playerId, i) => ({
    playerId,
    total: lines[i].total,
    ...rows[i],
    ...(winners === null ? {} : { won: winners.includes(i) }),
  }))
}

/** Le résumé à diffuser ; `players` suit l'ordre de passage. */
export function toLive(
  match: MatchInProgress,
  players: { name: string; nickname: string | null }[],
): LiveSummary {
  const { finished, fletanque, lines, powers, roundLabel, sides, thrower } = replay(match)
  const row = (i: number): LiveSummary['rows'][number] => {
    const line = lines[i]
    const hand = powers?.[i]
    return {
      id: match.order[i],
      team: false,
      name: players[i].name,
      nickname: players[i].nickname,
      active: !finished && i === thrower ? 'à la cible' : null,
      detail: line.secondary || line.lastDarts.map(dartLabel).join(' ') || 'pas encore tiré',
      score: match.game === '301' ? `↓ ${line.primary}` : line.primary,
      power: hand
        ? {
            emoji: POWER_BY_ID[hand.power].emoji,
            title: POWER_BY_ID[hand.power].title,
            used: hand.used,
          }
        : null,
    }
  }
  const team = (members: number[]): LiveSummary['rows'][number] => {
    const side = teamOf(members[0])
    return {
      ...row(members[0]),
      id: `equipe-${side}`,
      team: true,
      name: SIDE_LABEL[side],
      nickname: null,
      active: !finished && fletanque?.opener === side ? 'ouvre' : null,
      detail: members.map((i) => players[i].name).join(' & '),
    }
  }
  return {
    id: match.id,
    startedAt: match.startedAt,
    finished,
    round: roundLabel,
    rows: sides ? sides.map(team) : lines.map((_, i) => row(i)),
  }
}

/** Relit une partie gardée en JSON ; null si elle est illisible, périmée ou d'une autre version. */
export function parseMatch(raw: string | null, now = Date.now()): MatchInProgress | null {
  if (raw === null) return null
  try {
    const stored = JSON.parse(raw) as Partial<MatchInProgress> | null
    if (stored?.version !== VERSION || !stored.startedAt) return null
    if (!Array.isArray(stored.order) || !Array.isArray(stored.journal)) return null
    const age = now - new Date(stored.startedAt).getTime()
    return age < IN_PROGRESS_MAX_AGE_MS ? (stored as MatchInProgress) : null
  } catch {
    return null
  }
}
