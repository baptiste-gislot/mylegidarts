// Les trophées : une règle chacun, évaluée sur la carrière du joueur (career.ts).
//
// Les seuils viennent de l'historique de la ligue (1 643 parties, de juillet à
// décembre 2026) : chaque trophée ajouté le 2026-12-28 avait déjà été mérité par
// au moins un joueur. Record d'alors : 362 au défi, 174 pour une volée.

import {
  bestLeap,
  type Career,
  type CareerInput,
  type Challenge,
  type ChallengeSession,
  careerOf,
  lateDeficit,
  ledThroughout,
  longestRun,
  mostRepeated,
  type Stage,
  selfComparison,
  tookRevenge,
} from './career'
import { isBlank, isBreakfast, MISSING_TOTAL } from './eggs'
import type { Dart } from './scoring'
import { DARTS_PER_SESSION, PERFECT_VOLLEY, VOLLEYS_PER_SESSION } from './scoring'
import type { DuelStatRow } from './useLeague'

/** Les étagères de la vitrine, dans l'ordre. */
export const FAMILIES = [
  { id: 'precision', label: 'Précision' },
  { id: 'scores', label: 'Gros scores' },
  { id: 'regularite', label: 'Régularité' },
  { id: 'progression', label: 'Progression' },
  { id: 'assiduite', label: 'Assiduité' },
  { id: 'duels', label: 'Victoires et duels' },
  { id: 'jeux', label: 'Autres jeux' },
  { id: 'tournois', label: 'Tournois' },
  { id: 'secrets', label: 'Secrets' },
] as const
export type Family = (typeof FAMILIES)[number]['id']

export interface Badge {
  id: string
  family: Family
  icon: string
  label: string
  /** Condition à remplir, affichée telle quelle sous le badge. */
  description: string
  earned: boolean
  /** Caché derrière « ??? » tant qu'il n'est pas débloqué. */
  secret?: boolean
}

interface Rule {
  id: string
  icon: string
  label: string
  description: string
  earned: (career: Career) => boolean
}

interface SecretRule extends Rule {
  /** Mise en ligne : seules les parties jouées depuis comptent. */
  since: string
}

/** Total de partie qui vaut le trophée « Grosse artillerie ». */
export const BIG_SESSION = 350
/** Victoires contre un même adversaire pour « Bête noire ». */
export const NEMESIS_WINS = 10
/** Mise en ligne des premiers trophées secrets. */
export const SECRETS_SINCE = '2026-12-27T19:28:00Z'
/** Mise en ligne de la deuxième série. */
export const MORE_SECRETS_SINCE = '2026-12-28T23:00:00Z'
/** « Pas de contenu » : l'autre total introuvable, à la portée de tous. */
export const EMPTY_TOTAL = 204

// ---------- Vocabulaire des règles ----------

type DartTest = (dart: Dart) => boolean

const isTriple: DartTest = (dart) => dart.mult === 3
const isDouble: DartTest = (dart) => dart.mult === 2 && dart.sector !== 25
const isCentre: DartTest = (dart) => dart.sector === 25
const isBullseye: DartTest = (dart) => isCentre(dart) && dart.mult === 2
const isMiss: DartTest = (dart) => dart.sector === 0
const isTriple20: DartTest = (dart) => isTriple(dart) && dart.sector === 20
const isNumber =
  (sector: number): DartTest =>
  (dart) =>
    dart.sector === sector

const count = (darts: Dart[], test: DartTest) => darts.filter(test).length
const distinct = (values: (string | number)[]) => new Set(values).size

/** Au moins `n` fléchettes de ce type en carrière, dans une partie, dans une volée. */
const inCareer = (n: number, test: DartTest) => (c: Career) => count(c.darts, test) >= n
const inOneGame = (n: number, test: DartTest) => (c: Career) =>
  c.challenges.some((game) => count(game.darts, test) >= n)
const inOneHand = (n: number, test: DartTest) => (c: Career) =>
  c.hands.some((hand) => count(hand, test) >= n)

const reached = (total: number) => (c: Career) => c.challenges.some((game) => game.total >= total)
const threw = (total: number) => (c: Career) => c.scores.includes(total)
const threwAtLeast = (total: number) => (c: Career) => c.scores.some((score) => score >= total)

const isComplete = (game: Challenge) => game.hands.length === VOLLEYS_PER_SESSION
const isClean = (game: Challenge) =>
  game.darts.length === DARTS_PER_SESSION && !game.darts.some(isMiss)
/** `n` défis de suite qui remplissent la condition. */
const streakOf = (n: number, test: (game: Challenge) => boolean) => (c: Career) =>
  longestRun(c.challenges, test) >= n
const completeGame = (test: (game: Challenge) => boolean) => (c: Career) =>
  c.challenges.some((game) => isComplete(game) && test(game))

const sameNumber = (hand: Dart[]) => !isMiss(hand[0]) && distinct(hand.map((d) => d.sector)) === 1
const allMultipliers = (hand: Dart[]) =>
  distinct(hand.filter((d) => !isMiss(d)).map((d) => d.mult)) === 3

const totals = (c: Career) => c.challenges.map((game) => game.total)
const playedDays = (n: number) => (c: Career) => distinct(c.moments.map((m) => m.day)) >= n
const playedGames = (n: number) => (c: Career) => c.games.length >= n
const weekdaysPlayed = (c: Career) =>
  mostRepeated([...new Map(c.moments.map((m) => [m.day, m.week])).values()])
/** Semaines d'affilée avec au moins une partie. */
const weeksInARow = (c: Career) => {
  const weeks = [...new Set(c.moments.map((m) => m.week))].sort((a, b) => a - b)
  return weeks.length === 0
    ? 0
    : 1 +
        longestRun(
          weeks.slice(1).map((week, i) => week - weeks[i]),
          (gap) => gap === 1,
        )
}

const challengeWins = (c: Career) => c.challengeContests.filter((m) => m.result === 1)
const wonChallenge = (test: (match: Career['contests'][number]) => boolean) => (c: Career) =>
  challengeWins(c).some(test)
const winsAt = (game: string, n: number) => (c: Career) =>
  c.contests.filter((m) => m.game === game && m.result === 1).length >= n
const reachedStage = (stage: Stage) => (c: Career) => c.stages.has(stage)

// ---------- Les règles ----------

const RULES: Record<Exclude<Family, 'secrets'>, Rule[]> = {
  precision: [
    {
      id: 'bull',
      icon: '🎯',
      label: 'Mouche',
      description: 'Toucher le bullseye',
      earned: inCareer(1, isBullseye),
    },
    {
      id: 'full-range',
      icon: '🎹',
      label: 'Toute la gamme',
      description: 'Un simple, un double et un triple dans la même volée',
      earned: (c) => c.hands.some(allMultipliers),
    },
    {
      id: 'board-tour',
      icon: '🧭',
      label: 'Tour de cible',
      description: 'Avoir touché les 20 numéros',
      earned: (c) =>
        distinct(c.darts.filter((d) => !isMiss(d) && !isCentre(d)).map((d) => d.sector)) === 20,
    },
    {
      id: 'double-centre',
      icon: '👀',
      label: 'Doublé au centre',
      description: 'Deux fléchettes au centre dans la même volée',
      earned: inOneHand(2, isCentre),
    },
    {
      id: 'three-of-a-kind',
      icon: '🎰',
      label: 'Brelan',
      description: 'Trois fléchettes dans le même numéro, même volée',
      earned: (c) => c.hands.some(sameNumber),
    },
    {
      id: 'doubles-game',
      icon: '🎭',
      label: 'Double jeu',
      description: '3 doubles dans une partie',
      earned: inOneGame(3, isDouble),
    },
    {
      id: 'centre-25',
      icon: '❤️',
      label: 'Cœur de cible',
      description: '25 fléchettes au centre en carrière',
      earned: inCareer(25, isCentre),
    },
    {
      id: 'triples-game',
      icon: '🌧️',
      label: 'Pluie de triples',
      description: '5 triples dans une partie',
      earned: inOneGame(5, isTriple),
    },
    {
      id: 'triples-100',
      icon: '🔱',
      label: 'Cent triples',
      description: '100 triples en carrière',
      earned: inCareer(100, isTriple),
    },
    {
      id: 'doubles-50',
      icon: '👯',
      label: 'Cinquante doubles',
      description: '50 doubles en carrière',
      earned: inCareer(50, isDouble),
    },
    {
      id: 'home-of-20',
      icon: '🏠',
      label: 'La maison du 20',
      description: '25 triples 20 en carrière',
      earned: inCareer(25, isTriple20),
    },
    {
      id: 'triple-each-volley',
      icon: '🪜',
      label: 'Un par volée',
      description: 'Au moins un triple à chaque volée d’une partie',
      earned: completeGame((game) => game.hands.every((hand) => hand.some(isTriple))),
    },
    {
      id: 'three-triples',
      icon: '🧲',
      label: 'Tir groupé',
      description: 'Trois triples dans la même volée',
      earned: inOneHand(3, isTriple),
    },
    {
      id: 'bull-5',
      icon: '🪰',
      label: 'Cinq mouches',
      description: '5 bullseyes en carrière',
      earned: inCareer(5, isBullseye),
    },
    {
      id: 'hidden-shanghai',
      icon: '🥢',
      label: 'Shanghai clandestin',
      description: 'Simple, double et triple du même numéro dans une volée de défi',
      earned: (c) => c.hands.some((hand) => sameNumber(hand) && allMultipliers(hand)),
    },
    {
      id: 'all-triples',
      icon: '📚',
      label: 'Collectionneur',
      description: 'Le triple de chacun des 20 numéros',
      earned: (c) => distinct(c.darts.filter(isTriple).map((d) => d.sector)) === 20,
    },
    {
      id: 'triples-250',
      icon: '⚙️',
      label: 'Tripleur en série',
      description: '250 triples en carrière',
      earned: inCareer(250, isTriple),
    },
  ],
  scores: [
    {
      id: 'total-200',
      icon: '✌️',
      label: 'Deux cents',
      description: 'Une partie à 200 ou plus',
      earned: reached(200),
    },
    {
      id: 'volley-100',
      icon: '💯',
      label: 'Centaine',
      description: 'Une volée à 100 ou plus',
      earned: threwAtLeast(100),
    },
    {
      id: 'total-250',
      icon: '🔥',
      label: 'Deux cent cinquante',
      description: 'Une partie à 250 ou plus',
      earned: reached(250),
    },
    {
      id: 'total-300',
      icon: '🏔️',
      label: 'Trois cents',
      description: 'Une partie à 300 ou plus',
      earned: reached(300),
    },
    {
      id: 'volley-140',
      icon: '☄️',
      label: 'Presque parfait',
      description: 'Une volée à 140 ou plus',
      earned: threwAtLeast(140),
    },
    {
      id: 'big',
      icon: '🚀',
      label: 'Grosse artillerie',
      description: `Une partie à ${BIG_SESSION} ou plus`,
      earned: reached(BIG_SESSION),
    },
    {
      id: '180',
      icon: '💥',
      label: '180 !',
      description: 'Réussir une volée parfaite',
      earned: threw(PERFECT_VOLLEY),
    },
    {
      id: 'double-180',
      icon: '🔁',
      label: 'Récidiviste',
      description: 'Deux 180 en carrière',
      earned: (c) => c.scores.filter((score) => score === PERFECT_VOLLEY).length >= 2,
    },
  ],
  regularite: [
    {
      id: 'clean',
      icon: '🧼',
      label: 'Sans bavure',
      description: 'Une partie sans aucun raté',
      earned: streakOf(1, isClean),
    },
    {
      id: 'crescendo',
      icon: '🎼',
      label: 'Crescendo',
      description: 'Quatre volées, chacune meilleure que la précédente',
      earned: completeGame(({ scores }) => scores.every((s, i) => i === 0 || s > scores[i - 1])),
    },
    {
      id: 'metronome',
      icon: '⏱️',
      label: 'Métronome',
      description: '5 défis de suite à 150 ou plus',
      earned: streakOf(5, (game) => game.total >= 150),
    },
    {
      id: 'clean-3',
      icon: '✨',
      label: 'Série propre',
      description: '3 défis de suite sans aucun raté',
      earned: streakOf(3, isClean),
    },
    {
      id: 'cruise',
      icon: '✈️',
      label: 'Vitesse de croisière',
      description: '3 défis de suite à 200 ou plus',
      earned: streakOf(3, (game) => game.total >= 200),
    },
    {
      id: 'carbon-copy',
      icon: '🖨️',
      label: 'Copie conforme',
      description: 'Quatre volées dans un écart de 5 points',
      earned: completeGame(({ scores }) => Math.max(...scores) - Math.min(...scores) <= 5),
    },
    {
      id: 'no-waste',
      icon: '♻️',
      label: 'Rien à jeter',
      description: 'Quatre volées à 50 ou plus dans la même partie',
      earned: completeGame(({ scores }) => Math.min(...scores) >= 50),
    },
    {
      id: 'swiss-clock',
      icon: '🕰️',
      label: 'Horloge suisse',
      description: '10 défis de suite à 150 ou plus',
      earned: streakOf(10, (game) => game.total >= 150),
    },
    {
      id: 'clean-50',
      icon: '🧤',
      label: 'Mains propres',
      description: '50 défis sans aucun raté',
      earned: (c) => c.challenges.filter(isClean).length >= 50,
    },
  ],
  progression: [
    {
      id: 'day-of-grace',
      icon: '🌈',
      label: 'Jour de grâce',
      description: 'Un défi à 100 points au-dessus de sa moyenne',
      earned: (c) => selfComparison(totals(c)).some(({ gap }) => gap >= 100),
    },
    {
      id: 'new-peak',
      icon: '⛰️',
      label: 'Nouveau sommet',
      description: 'Battre son record après au moins 10 défis',
      earned: (c) => selfComparison(totals(c)).some(({ record }) => record),
    },
    {
      id: 'in-form',
      icon: '📈',
      label: 'En pleine forme',
      description: '5 défis de suite au-dessus de sa moyenne',
      earned: (c) => longestRun(selfComparison(totals(c)), ({ gap }) => gap > 0) >= 5,
    },
    {
      id: 'ever-higher',
      icon: '🎈',
      label: 'Toujours plus haut',
      description: 'Battre son record après au moins 50 défis',
      earned: (c) => selfComparison(totals(c), 50).some(({ record }) => record),
    },
    {
      id: 'new-level',
      icon: '🧗',
      label: 'Cap franchi',
      description: '10 défis de suite, en moyenne 40 points au-dessus de sa moyenne d’avant',
      earned: (c) => bestLeap(totals(c)) >= 40,
    },
  ],
  assiduite: [
    {
      id: 'regular',
      icon: '🎪',
      label: 'Habitué',
      description: '10 défis joués',
      earned: (c) => c.challenges.length >= 10,
    },
    {
      id: 'marathon',
      icon: '🏃',
      label: 'Marathonien',
      description: '50 défis joués',
      earned: (c) => c.challenges.length >= 50,
    },
    {
      id: 'days-20',
      icon: '📅',
      label: 'Vingt jours',
      description: 'Avoir joué 20 jours différents',
      earned: playedDays(20),
    },
    {
      id: 'months-6',
      icon: '🗓️',
      label: 'Six mois',
      description: 'Avoir joué pendant 6 mois différents',
      earned: (c) => distinct(c.moments.map((m) => m.month)) >= 6,
    },
    {
      id: 'games-100',
      icon: '🪖',
      label: 'Centurion',
      description: '100 parties, tous jeux confondus',
      earned: playedGames(100),
    },
    {
      id: 'days-50',
      icon: '⛺',
      label: 'Cinquante jours',
      description: 'Avoir joué 50 jours différents',
      earned: playedDays(50),
    },
    {
      id: 'weeks-10',
      icon: '⚓',
      label: 'Fidèle au poste',
      description: 'Au moins une partie par semaine, 10 semaines de suite',
      earned: (c) => weeksInARow(c) >= 10,
    },
    {
      id: 'marathon-day',
      icon: '🥵',
      label: 'Journée marathon',
      description: '7 parties le même jour',
      earned: (c) => mostRepeated(c.moments.map((m) => m.day)) >= 7,
    },
    {
      id: 'full-week',
      icon: '🖐️',
      label: 'Semaine pleine',
      description: 'Jouer 5 jours de la même semaine',
      earned: (c) => weekdaysPlayed(c) >= 5,
    },
    {
      id: 'games-200',
      icon: '🏛️',
      label: 'Pilier',
      description: '200 parties, tous jeux confondus',
      earned: playedGames(200),
    },
  ],
  duels: [
    {
      id: 'hold-up',
      icon: '🦹',
      label: 'Hold-up',
      description: 'Gagner un défi en prenant la tête à la dernière volée',
      earned: wonChallenge((match) => lateDeficit(match) > 0),
    },
    {
      id: 'trophy-hunt',
      icon: '🗡️',
      label: 'Tableau de chasse',
      description: 'Avoir battu 10 joueurs différents au défi',
      earned: (c) =>
        distinct(
          c.challengeContests.flatMap(({ mine, others }) =>
            others.filter((other) => other.total < mine.total).map((other) => other.player_id),
          ),
        ) >= 10,
    },
    {
      id: 'wins-10',
      icon: '🥇',
      label: 'Dix victoires',
      description: '10 défis gagnés',
      earned: (c) => challengeWins(c).length >= 10,
    },
    {
      id: 'good-loser',
      icon: '🎩',
      label: 'Beau perdant',
      description: 'Perdre un défi avec 200 points ou plus',
      earned: (c) => c.challengeContests.some((m) => m.result === -1 && m.mine.total >= 200),
    },
    {
      id: 'big-table',
      icon: '🍽️',
      label: 'Grande tablée',
      description: 'Gagner un défi à 6 joueurs ou plus',
      earned: wonChallenge((match) => match.others.length >= 5),
    },
    {
      id: 'wire-to-wire',
      icon: '🚩',
      label: 'De bout en bout',
      description: 'En tête après chaque volée d’un défi, à 4 joueurs ou plus',
      earned: wonChallenge((match) => match.others.length >= 3 && ledThroughout(match)),
    },
    {
      id: 'photo-finish',
      icon: '📸',
      label: 'Photo-finish',
      description: 'Gagner un défi de 3 points ou moins',
      earned: wonChallenge((match) => match.margin <= 3),
    },
    {
      id: 'landslide',
      icon: '🚜',
      label: 'Balade de santé',
      description: 'Gagner un défi avec 100 points d’avance',
      earned: wonChallenge((match) => match.margin >= 100),
    },
    {
      id: 'wins-in-a-row',
      icon: '🍀',
      label: 'Quatre à la suite',
      description: '4 défis gagnés d’affilée',
      earned: (c) => longestRun(c.challengeContests, (m) => m.result === 1) >= 4,
    },
    {
      id: 'comeback',
      icon: '🪃',
      label: 'Remontada',
      description: 'Gagner un défi après 50 points de retard avant la dernière volée',
      earned: wonChallenge((match) => lateDeficit(match) >= 50),
    },
    {
      id: 'duels-10',
      icon: '🤺',
      label: 'Duelliste',
      description: '10 duels gagnés',
      earned: (c) => c.duels.reduce((sum, duel) => sum + duel.wins, 0) >= 10,
    },
    {
      id: 'revenge',
      icon: '⚔️',
      label: 'Revanche',
      description: 'Gagner un duel après 3 défaites de suite contre le même joueur',
      earned: (c) => tookRevenge(c.contests, 3),
    },
    {
      id: 'nemesis',
      icon: '😈',
      label: 'Bête noire',
      description: `${NEMESIS_WINS} victoires contre un même joueur`,
      earned: (c) => c.duels.some((duel) => duel.wins >= NEMESIS_WINS),
    },
    {
      id: 'untouchable',
      icon: '👑',
      label: 'Intouchable',
      description: 'Mener tous ses face-à-face',
      earned: (c) => c.duels.length >= 2 && c.duels.every((duel) => duel.wins > duel.losses),
    },
    {
      id: 'wins-50',
      icon: '🦁',
      label: 'Cinquante victoires',
      description: '50 défis gagnés',
      earned: (c) => challengeWins(c).length >= 50,
    },
  ],
  jeux: [
    {
      id: 'fletanque-win',
      icon: '🍹',
      label: 'Bien placé',
      description: 'Gagner une flétanque',
      earned: winsAt('fletanque', 1),
    },
    {
      id: 'games-4',
      icon: '🧩',
      label: 'Touche-à-tout',
      description: 'Jouer à 4 jeux différents',
      earned: (c) => c.gameKinds.size >= 4,
    },
    {
      id: 'shanghai-win',
      icon: '🐉',
      label: 'Maître de Shanghai',
      description: 'Gagner un Shanghai',
      earned: winsAt('shanghai', 1),
    },
    {
      id: 'games-3-wins',
      icon: '🃏',
      label: 'Polyvalent',
      description: 'Gagner à 3 jeux différents',
      earned: (c) => distinct(c.contests.filter((m) => m.result === 1).map((m) => m.game)) >= 3,
    },
    {
      id: 'shanghai-100',
      icon: '🏮',
      label: 'Cent à Shanghai',
      description: '100 points ou plus dans un Shanghai',
      earned: (c) => c.games.some((game) => game.mode === 'shanghai' && game.total >= 100),
    },
    {
      id: 'fletanque-3-wins',
      icon: '🐷',
      label: 'Roi du cochonnet',
      description: '3 flétanques gagnées',
      earned: winsAt('fletanque', 3),
    },
    {
      id: 'cricket-win',
      icon: '🦗',
      label: 'Tout fermé',
      description: 'Gagner un Cricket',
      earned: winsAt('cricket', 1),
    },
    {
      id: 'killer-win',
      icon: '🔪',
      label: 'Dernier debout',
      description: 'Gagner un Killer',
      earned: winsAt('killer', 1),
    },
  ],
  tournois: [
    {
      id: 'tournament-in',
      icon: '🎟️',
      label: 'Engagé',
      description: 'Participer à un tournoi',
      earned: reachedStage('engage'),
    },
    {
      id: 'tournament-bracket',
      icon: '🎖️',
      label: 'Qualifié',
      description: 'Sortir des poules d’un tournoi',
      earned: reachedStage('qualifie'),
    },
    {
      id: 'tournament-final',
      icon: '🥈',
      label: 'Finaliste',
      description: 'Jouer la finale d’un tournoi',
      earned: reachedStage('finaliste'),
    },
    {
      id: 'tournament-win',
      icon: '🏆',
      label: 'Champion',
      description: 'Gagner un tournoi',
      earned: reachedStage('champion'),
    },
  ],
}

const SECRETS: SecretRule[] = [
  {
    id: 'secret-404',
    icon: '👻',
    label: 'Introuvable',
    description: `Une partie à ${EMPTY_TOTAL} ou ${MISSING_TOTAL} tout rond`,
    since: SECRETS_SINCE,
    earned: (c) =>
      c.challenges.some(
        ({ total, created_at }) =>
          total === MISSING_TOTAL ||
          (total === EMPTY_TOTAL && Date.parse(created_at) >= Date.parse(MORE_SECRETS_SINCE)),
      ),
  },
  {
    id: 'secret-air',
    icon: '🌬️',
    label: 'Courant d’air',
    description: 'Trois ratés dans la même volée',
    since: SECRETS_SINCE,
    earned: (c) => c.hands.some(isBlank),
  },
  {
    id: 'secret-breakfast',
    icon: '🥐',
    label: 'Petit déjeuner',
    description: 'Un 20, un 5 et un 1 dans la même volée',
    since: SECRETS_SINCE,
    earned: (c) => c.hands.some(isBreakfast),
  },
  {
    id: 'secret-42',
    icon: '🐬',
    label: 'La réponse',
    description: 'Une volée à 42',
    since: SECRETS_SINCE,
    earned: threw(42),
  },
  {
    id: 'secret-69',
    icon: '😏',
    label: 'Nice',
    description: 'Une volée à 69',
    since: SECRETS_SINCE,
    earned: threw(69),
  },
  {
    id: 'secret-33',
    icon: '🩺',
    label: 'Dites 33',
    description: 'Une volée à 33',
    since: MORE_SECRETS_SINCE,
    earned: threw(33),
  },
  {
    id: 'secret-mirror',
    icon: '🪞',
    label: 'Miroir',
    description: 'Un total à trois chiffres qui se lit dans les deux sens',
    since: MORE_SECRETS_SINCE,
    earned: (c) => totals(c).some((t) => t >= 100 && Math.floor(t / 100) === t % 10),
  },
  {
    id: 'secret-roller-coaster',
    icon: '🎢',
    label: 'Montagnes russes',
    description: 'Une volée à 90 ou plus et une à 20 ou moins dans la même partie',
    since: MORE_SECRETS_SINCE,
    earned: completeGame(({ scores }) => Math.max(...scores) >= 90 && Math.min(...scores) <= 20),
  },
  {
    id: 'secret-tentacles',
    icon: '🐙',
    label: 'Tentacules',
    description: 'Deux 8 dans la même partie',
    since: MORE_SECRETS_SINCE,
    earned: inOneGame(2, isNumber(8)),
  },
  {
    id: 'secret-km-21',
    icon: '👟',
    label: 'Kilomètre 21',
    description: '21 parties dans le même mois',
    since: MORE_SECRETS_SINCE,
    earned: (c) => mostRepeated(c.moments.map((m) => m.month)) >= 21,
  },
  {
    id: 'secret-three',
    icon: '🤏',
    label: 'Trois fois rien',
    description: 'Une volée à 3 points',
    since: MORE_SECRETS_SINCE,
    earned: threw(3),
  },
  {
    id: 'secret-unfair',
    icon: '😤',
    label: 'C’est pas juste !',
    description: 'Perdre un défi de 3 points ou moins',
    since: MORE_SECRETS_SINCE,
    earned: (c) => c.challengeContests.some((m) => m.result === -1 && m.margin >= -3),
  },
  {
    id: 'secret-copy-paste',
    icon: '📋',
    label: 'Copier-coller',
    description: 'Le même total deux défis de suite',
    since: MORE_SECRETS_SINCE,
    earned: (c) => totals(c).some((total, i, all) => i > 0 && total === all[i - 1]),
  },
  {
    id: 'secret-under-control',
    icon: '👔',
    label: 'Sous contrôle',
    description: 'Trois 16 dans la même partie',
    since: MORE_SECRETS_SINCE,
    earned: inOneGame(3, isNumber(16)),
  },
  {
    id: 'secret-slow-180',
    icon: '🐌',
    label: '180 en quatre fois',
    description: 'Une partie à 180 tout rond',
    since: MORE_SECRETS_SINCE,
    earned: (c) => totals(c).includes(PERFECT_VOLLEY),
  },
  {
    id: 'secret-tie',
    icon: '🤝',
    label: 'Ex æquo',
    description: 'Finir un défi à égalité en tête',
    since: MORE_SECRETS_SINCE,
    earned: (c) => c.challengeContests.some((m) => m.margin === 0),
  },
  {
    id: 'secret-early-bird',
    icon: '☕',
    label: 'Avant le café',
    description: 'Une partie avant 9 h',
    since: MORE_SECRETS_SINCE,
    earned: (c) => c.moments.some((m) => m.hour < 9),
  },
]

/** Ce que les défis du joueur ne disent pas : ses autres parties, ses adversaires, ses tournois. */
export type LeagueLife = Omit<CareerInput, 'sessions' | 'duels'>
const NOTHING_ELSE: LeagueLife = { playerId: '', games: [], tournaments: [] }

/** Trophées du joueur, tous listés — `earned` dit lesquels sont débloqués. */
export function computeBadges(
  sessions: ChallengeSession[],
  duels: DuelStatRow[],
  life: LeagueLife = NOTHING_ELSE,
): Badge[] {
  const input = { sessions, duels, ...life }
  const career = careerOf(input)
  const since = new Map(
    [...new Set(SECRETS.map((rule) => rule.since))].map((date) => [date, careerOf(input, date)]),
  )
  return FAMILIES.flatMap(({ id: family }): Badge[] =>
    family === 'secrets'
      ? SECRETS.map(({ since: date, earned, ...rule }) => ({
          ...rule,
          family,
          secret: true,
          earned: earned(since.get(date)!),
        }))
      : RULES[family].map(({ earned, ...rule }) => ({ ...rule, family, earned: earned(career) })),
  )
}
