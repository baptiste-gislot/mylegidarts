// Les jeux au tour par tour, tels que l'app les présente : nom, règle en une
// phrase, et comment lire le score enregistré. Les règles elles-mêmes vivent
// dans lib/games/, le moteur dans lib/turnGames.

import { CLOCK_STEPS, clockRules, clockTarget } from './games/aroundTheClock'
import { CRICKET_ROUNDS, type CricketState, cricketRules } from './games/cricket'
import { drawKillerNumbers, killerRules } from './games/killer'
import { drawShanghaiTargets, SHANGHAI_ROUNDS, shanghaiRules } from './games/shanghai'
import type { Dart } from './scoring'
import {
  type PlayerView,
  replayTurnGame,
  type TurnReplay,
  type TurnRules,
  type TurnSetup,
} from './turnGames'

export const TURN_GAME_IDS = ['cricket', 'clock', 'killer', 'shanghai'] as const
export type TurnGameId = (typeof TURN_GAME_IDS)[number]

export interface TurnGameEntry {
  label: string
  /** La règle en une phrase, sous le choix du jeu. */
  pitch: string
  minPlayers: number
  replay: (players: number, setup: TurnSetup, journal: Dart[]) => TurnReplay<unknown>
  view: (state: unknown, player: number) => PlayerView
  total: (state: unknown, player: number) => number
  /** Le score enregistré, tel qu'on le lit dans l'historique. */
  totalLabel: (total: number) => string
  isOut: (state: unknown, player: number) => boolean
  /** Ce que le hasard décide au lancement. */
  draw: (players: number) => TurnSetup
  /** Le tirage, révélé à l'écran ligne par ligne. */
  reveals: (setup: TurnSetup, names: string[]) => string[]
  /** Ce que l'annonceur ajoute à l'ouverture. */
  openingCall: (setup: TurnSetup) => string | null
  roundLabel: (state: unknown, round: number) => string
  /** Ce que l'annonceur dit quand une manche commence. */
  roundCall: (state: unknown, round: number) => string | null
  /** Ce que le lanceur doit viser. */
  goal: (view: PlayerView) => string | null
  /** Le nombre à faire défiler, null si l'affichage n'est pas un compteur. */
  counter: (state: unknown, player: number) => number | null
  /** Le nom du coup qui a mis fin à la partie sur-le-champ. */
  specialWin: (state: unknown) => string | null
  /** L'état du Cricket, pour dessiner sa grille ; null ailleurs. */
  cricket: (state: unknown) => CricketState | null
}

/** Ce qu'un jeu a de particulier ; tout est facultatif. */
interface TurnExtras<S> {
  draw?: (players: number) => TurnSetup
  reveals?: (setup: TurnSetup, names: string[]) => string[]
  openingCall?: (setup: TurnSetup) => string | null
  roundLabel?: (state: S, round: number) => string
  roundCall?: (state: S, round: number) => string
  goal?: (view: PlayerView) => string
  counter?: (state: S, player: number) => number
  specialWin?: (state: S) => string | null
  cricket?: (state: S) => CricketState
}

function bind<S>(rules: TurnRules<S>, extras: TurnExtras<S> = {}) {
  return {
    isOut: (state: unknown, player: number) => rules.isOut(state as S, player),
    draw: extras.draw ?? (() => ({})),
    reveals: extras.reveals ?? (() => []),
    openingCall: extras.openingCall ?? (() => null),
    roundLabel: (state: unknown, round: number) =>
      extras.roundLabel?.(state as S, round) ?? `Tour ${round + 1}`,
    roundCall: (state: unknown, round: number) => extras.roundCall?.(state as S, round) ?? null,
    goal: (view: PlayerView) => extras.goal?.(view) ?? null,
    counter: (state: unknown, player: number) => extras.counter?.(state as S, player) ?? null,
    specialWin: (state: unknown) => extras.specialWin?.(state as S) ?? null,
    cricket: (state: unknown) => extras.cricket?.(state as S) ?? null,
    minPlayers: rules.minPlayers,
    replay: (players: number, setup: TurnSetup, journal: Dart[]) =>
      replayTurnGame(rules, players, setup, journal) as TurnReplay<unknown>,
    view: (state: unknown, player: number) => rules.view(state as S, player),
    total: (state: unknown, player: number) => rules.total(state as S, player),
  }
}

const points = (total: number) => `${total} pt${total > 1 ? 's' : ''}`

export const TURN_GAMES: Record<TurnGameId, TurnGameEntry> = {
  cricket: {
    label: 'Cricket',
    pitch:
      'Fermez 15 à 20 et le bull, marquez sur ce que les autres n’ont pas fermé. 20 volées maximum.',
    ...bind(cricketRules, {
      roundLabel: (_state, round) => `Volée ${round + 1} sur ${CRICKET_ROUNDS}`,
      cricket: (state) => state,
    }),
    totalLabel: points,
  },
  clock: {
    label: 'Around the clock',
    pitch: 'De 1 à 20 dans l’ordre, puis le bull. Le premier qui boucle le tour gagne.',
    ...bind(clockRules, { goal: (view) => `Vise le ${view.primary}` }),
    totalLabel: (total) =>
      total >= CLOCK_STEPS
        ? 'tour bouclé'
        : `arrêté au ${clockTarget(total) === 25 ? 'bull' : clockTarget(total)}`,
  },
  killer: {
    label: 'Killer',
    pitch:
      'Un numéro chacun, une seule vie. Touchez votre double pour devenir killer, puis éliminez les autres sur leur double.',
    ...bind(killerRules, {
      draw: (players) => ({ numbers: drawKillerNumbers(players) }),
      reveals: ({ numbers = [] }, names) =>
        numbers.map((number, i) => `🎯 ${names[i]} a le ${number}`),
    }),
    totalLabel: (total) => (total === 0 ? 'éliminé' : 'survivant'),
  },
  shanghai: {
    label: 'Shanghai',
    pitch:
      'Sept manches, une par numéro. Simple, double et triple dans la même volée : victoire immédiate.',
    ...bind(shanghaiRules, {
      draw: () => ({ targets: drawShanghaiTargets() }),
      reveals: ({ targets = [] }) => [`🎯 Les numéros à viser : ${targets.join(', ')}`],
      openingCall: ({ targets }) =>
        targets ? `Première manche : on vise le ${targets[0]}.` : null,
      roundLabel: (state, round) =>
        `Manche ${round + 1} sur ${SHANGHAI_ROUNDS} · on vise le ${state.targets[round]}`,
      roundCall: (state, round) => `Manche ${round + 1} : on vise le ${state.targets[round]} !`,
      counter: (state, player) => state.points[player],
      specialWin: (state) => (state.shanghai === null ? null : 'Shanghai !'),
    }),
    totalLabel: points,
  },
}

export function isTurnGame(mode: string): mode is TurnGameId {
  return (TURN_GAME_IDS as readonly string[]).includes(mode)
}

/** Le nom d'un jeu tel qu'on l'affiche, quel qu'il soit. */
export function gameLabel(mode: string): string {
  if (isTurnGame(mode)) return TURN_GAMES[mode].label
  if (mode === '301') return '301'
  if (mode === 'fletanque') return 'Flétanque'
  return 'Défi 4 volées'
}
