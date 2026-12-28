// Le vocabulaire de la partie en cours : ce que l'écran de jeu lui dit, ce
// qu'il y lit, et ce que chaque jeu doit savoir répondre derrière elle.

import type { ClosedMene, FletanqueEvent, SessionFletanque, Side } from '../fletanque'
import type { CricketState } from '../games/cricket'
import type { MatchEvent, PowerId, SessionPowers } from '../powers'
import type { Dart } from '../scoring'
import type { TurnNote, TurnSetup } from '../turnGames'

/** Ce qui s'inscrit au journal : une fléchette, un pouvoir ou le décompte d'une mène. */
export type PlayEvent = MatchEvent | FletanqueEvent

/** Ce que le hasard a décidé au lancement. */
export interface Draw extends TurnSetup {
  /** Le pouvoir de chacun, dans la variante avec pouvoirs. */
  powers?: PowerId[]
  /** Flétanque : l'équipe qui ouvre la première mène. */
  opener?: Side
}

export interface PlayerLine {
  /** Le score de partie, tel qu'il s'enregistre. */
  total: number
  /** Ce que le tableau affiche en grand, et en petit dessous. */
  primary: string
  secondary: string
  /** Le nombre à faire défiler, null quand l'affichage n'est pas un compteur. */
  counter: number | null
  /** Éliminé : il ne lance plus. */
  out: boolean
  /** Ses dernières fléchettes : la volée en cours, sinon la précédente. */
  lastDarts: Dart[]
  /** Son score en toutes lettres, pour la fin de partie. */
  result: string
  /** Une précision sous le score final. */
  remark: string | null
}

export interface ClosedVolley {
  player: number
  /** Manche de cette volée, à partir de 0. */
  round: number
  /** Les fléchettes vraiment lancées. */
  darts: Dart[]
  /** Points de la volée ; 0 si elle est annulée. */
  total: number
  /** Le score de partie du lanceur avant cette volée. */
  before: number
  /** 301 : la volée a dépassé zéro, elle est annulée. */
  busted: boolean
  /** Dernière volée de ce joueur dans la partie. */
  last: boolean
}

/** Le pouvoir d'un joueur, et ce qu'il peut en faire maintenant. */
export interface PowerHand {
  power: PowerId
  used: boolean
  /** Pourquoi il ne peut pas servir maintenant, null s'il est jouable. */
  refusal: string | null
  /** Les pouvoirs déjà joués, à copier. */
  copyable: PowerId[]
  /** Les fléchettes de sa dernière volée, et où elles peuvent glisser. */
  shifts: { slot: number; from: Dart; dart: Dart }[]
}

/** L'état d'une partie, relu depuis son journal. */
export interface Position {
  finished: boolean
  /** Joueur à la cible ; partie finie, l'auteur du dernier lancer. */
  thrower: number
  round: number
  roundLabel: string
  /** Ce que le lanceur doit viser, s'il y a lieu. */
  goal: string | null
  /** La volée affichée ; partie finie, la dernière jouée y reste. */
  slots: (Dart | null)[]
  /** Avec pouvoirs : l'emplacement de la fléchette à relancer. */
  pendingSlot: number | null
  /** La volée d'avant celle qui est affichée. */
  lastVolley: { player: number; darts: Dart[] } | null
  lines: PlayerLine[]
  powers: PowerHand[] | null
  fletanque: { scores: [number, number]; opener: Side; menes: ClosedMene[] } | null
  /** La grille du Cricket se dessine à partir de l'état de son jeu. */
  cricket: CricketState | null
}

/** Ce qu'un jeu répond à la partie en cours ; l'écran n'en voit que la `Position`. */
export interface Replay extends Position {
  /** Les vainqueurs ; null quand c'est le plus gros total qui l'emporte. */
  winners: number[] | null
  /** Les camps, quand on ne joue pas chacun pour soi. */
  sides: number[][] | null
  /** Ce qu'a provoqué le dernier événement du journal. */
  closed: ClosedVolley | null
  note: TurnNote | null
  special: string | null
  mene: ClosedMene | null
  /** Ce que l'annonceur dit au début de cette manche. */
  roundCall: string | null
  /** 301 : les points qui restent au lanceur, pour lui conseiller un finish. */
  remaining: number | null
  /** La part de chaque ligne enregistrée que seul le jeu connaît. */
  rows: { darts: Dart[]; powers?: SessionPowers; fletanque?: SessionFletanque }[]
}

export interface Game {
  draw(players: number): Draw
  /** Pourquoi cet événement ne peut pas être joué maintenant ; null s'il est valable. */
  refusal(players: number, draw: Draw, journal: PlayEvent[], event: PlayEvent): string | null
  replay(players: number, draw: Draw, journal: PlayEvent[]): Replay
  /** Le tirage révélé joueur par joueur, puis la phrase d'ouverture. */
  opening(draw: Draw, names: string[]): { reveals: string[]; lead: string }
}

/** Les réponses d'un jeu qui n'a rien de particulier à dire. */
export const PLAIN = {
  goal: null,
  pendingSlot: null,
  powers: null,
  fletanque: null,
  cricket: null,
  sides: null,
  note: null,
  special: null,
  mene: null,
  roundCall: null,
  remaining: null,
} satisfies Partial<Replay>

export const WRONG_EVENT = 'Cette action n’existe pas dans ce jeu.'

/** Les fléchettes d'un journal, dans l'ordre. */
export function dartsOf(journal: PlayEvent[]): Dart[] {
  return journal.flatMap((event) => (event.kind === 'dart' ? [event.dart] : []))
}

/** Une volée prête à afficher : ses fléchettes, puis ses emplacements vides. */
export function slotsOf(darts: (Dart | null)[], size: number): (Dart | null)[] {
  return Array.from({ length: size }, (_, i) => darts[i] ?? null)
}
