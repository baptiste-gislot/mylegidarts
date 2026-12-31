// Les trophées : une règle chacun, évaluée sur la carrière du joueur (career.ts).
//
// Les seuils viennent de l'historique de la ligue (1 643 parties, de juillet à
// décembre 2026) : chaque trophée ajouté le 2026-12-28 avait déjà été mérité par
// au moins un joueur. Record d'alors : 362 au défi, 174 pour une volée.
// Même règle pour les 26 du 2026-12-30, relus sur 1 653 parties, et pour les 22
// du 2026-12-31, les chambreurs : ils se gagnent en ratant ou en perdant.

import {
  bestLeap,
  type Career,
  type CareerInput,
  type Challenge,
  type ChallengeSession,
  type Contest,
  careerOf,
  lateDeficit,
  ledEveryDuel,
  ledThroughout,
  longestRun,
  momentOf,
  mostRepeated,
  type Stage,
  selfComparison,
  tookRevenge,
  trailedUntilLast,
} from './career'
import { isBlank, isBreakfast, MISSING_TOTAL } from './eggs'
import type { Dart } from './scoring'
import {
  bestVolley,
  DARTS_PER_SESSION,
  PERFECT_VOLLEY,
  sessionTotal,
  VOLLEYS_PER_SESSION,
} from './scoring'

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
  /** Où il en est ; absent s'il est gagné, secret, ou se joue en une seule fois. */
  progress?: Progress
  /** Au-delà du 100 % : il ne compte ni dans la collection, ni dans son étagère. */
  bonus?: boolean
  /** Caché derrière « ??? » tant qu'il n'est pas débloqué. */
  secret?: boolean
  /** L'énigme d'un secret à gagner : l'étagère qui la révèle, et son texte une fois révélée. */
  clue?: { shelf: Family; text: string | null }
}

export interface Progress {
  now: number
  target: number
  /** Chaque partie rapproche du but ; sinon, c'est le meilleur essai. */
  adds: boolean
}

/** Ce qu'il faut atteindre, et comment on le mesure sur une carrière. */
interface Goal {
  target: number
  measure: (career: Career) => number
  adds?: boolean
}

interface Rule extends Goal {
  id: string
  icon: string
  label: string
  description: string
  bonus?: boolean
}

interface SecretRule extends Rule {
  /** Mise en ligne : seules les parties jouées depuis comptent. */
  since: string
  /** L'énigme, et l'étagère à finir pour la lire. */
  clue: { shelf: Family; text: string }
}

/** Total de partie qui vaut le trophée « Grosse artillerie ». */
export const BIG_SESSION = 350
/** Victoires contre un même adversaire pour « Bête noire ». */
export const NEMESIS_WINS = 10
/** Mise en ligne des premiers trophées secrets. */
export const SECRETS_SINCE = '2026-12-27T19:28:00Z'
/** Mise en ligne de la deuxième série. */
export const MORE_SECRETS_SINCE = '2026-12-28T23:00:00Z'
/** Mise en ligne de la troisième série. */
export const THIRD_SECRETS_SINCE = '2026-12-30T23:00:00Z'
/** Mise en ligne de la quatrième série. */
export const FOURTH_SECRETS_SINCE = '2026-12-31T23:00:00Z'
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
/** Le 1 et le 5, de part et d'autre du 20. */
const isNextTo20: DartTest = (dart) => dart.sector === 1 || dart.sector === 5

const count = (darts: Dart[], test: DartTest) => darts.filter(test).length
const distinct = (values: (string | number)[]) => new Set(values).size

const top = (values: number[]) => Math.max(0, ...values)

/** Un total qui grossit de partie en partie. */
const sum = (target: number, measure: Goal['measure']): Goal => ({ target, measure, adds: true })
/** Un exploit : seul le meilleur essai compte. */
const best = (target: number, measure: Goal['measure']): Goal => ({ target, measure })
/** Un fait : il est arrivé, ou pas. */
const once = (test: (career: Career) => boolean): Goal => best(1, (c) => (test(c) ? 1 : 0))

/** Au moins `n` fléchettes de ce type en carrière, dans une partie, dans une volée. */
const inCareer = (n: number, test: DartTest) => sum(n, (c) => count(c.darts, test))
const inOneGame = (n: number, test: DartTest) =>
  best(n, (c) => top(c.challenges.map((game) => count(game.darts, test))))
const inOneHand = (n: number, test: DartTest) =>
  best(n, (c) => top(c.hands.map((hand) => count(hand, test))))

const reached = (total: number) => best(total, (c) => top(totals(c)))
const threw = (total: number) => once((c) => c.scores.includes(total))
const threwAtLeast = (total: number) => best(total, (c) => top(c.scores))

const isComplete = (game: Challenge) => game.hands.length === VOLLEYS_PER_SESSION
const isClean = (game: Challenge) =>
  game.darts.length === DARTS_PER_SESSION && !game.darts.some(isMiss)
/** `n` défis de suite qui remplissent la condition. */
const streakOf = (n: number, test: (game: Challenge) => boolean) =>
  best(n, (c) => longestRun(c.challenges, test))
const completeGame = (test: (game: Challenge) => boolean) =>
  once((c) => c.challenges.some((game) => isComplete(game) && test(game)))

const sameNumber = (hand: Dart[]) => !isMiss(hand[0]) && distinct(hand.map((d) => d.sector)) === 1
const allMultipliers = (hand: Dart[]) =>
  distinct(hand.filter((d) => !isMiss(d)).map((d) => d.mult)) === 3

/** Deux fléchettes dans le même triple. */
const hasTwinTriples = (hand: Dart[]) => {
  const triples = hand.filter(isTriple).map((d) => d.sector)
  return distinct(triples) < triples.length
}
/** Trois numéros qui se suivent, dans n'importe quel ordre. */
const isStraight = (hand: Dart[]) => {
  const [a, b, c] = hand.map((d) => d.sector).sort((x, y) => x - y)
  return a > 0 && b === a + 1 && c === b + 1
}
const numbersHit = (darts: Dart[]) => distinct(darts.filter((d) => !isMiss(d)).map((d) => d.sector))

const totals = (c: Career) => c.challenges.map((game) => game.total)
/** Ce que chaque défi gagne ou perd sur celui d'avant. */
const steps = (c: Career) => {
  const all = totals(c)
  return all.slice(1).map((total, i) => total - all[i])
}
const playedDays = (n: number) => sum(n, (c) => distinct(c.moments.map((m) => m.day)))
const playedGames = (n: number) => sum(n, (c) => c.games.length)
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
const wonChallenge = (test: (match: Contest) => boolean) => once((c) => challengeWins(c).some(test))
const challengeLosses = (c: Career) => c.challengeContests.filter((m) => m.result === -1)
const lostChallenge = (test: (match: Contest) => boolean) =>
  once((c) => challengeLosses(c).some(test))
/** Ses défis à trois joueurs ou plus, où finir deuxième n'est pas finir dernier. */
const crowded = (c: Career) => c.challengeContests.filter((m) => m.others.length >= 2)
/** Combien d'adversaires ont fait mieux que lui. */
const ahead = ({ mine, others }: Contest) =>
  others.filter((other) => other.total > mine.total).length
const winsAt = (game: string, n: number) =>
  sum(n, (c) => c.contests.filter((m) => m.game === game && m.result === 1).length)
const reachedStage = (stage: Stage) => once((c) => c.stages.has(stage))

// ---------- Les règles ----------

const RULES: Record<Exclude<Family, 'secrets'>, Rule[]> = {
  precision: [
    {
      id: 'bull',
      icon: '🎯',
      label: 'Mouche',
      description: 'Toucher le bullseye',
      ...inCareer(1, isBullseye),
    },
    {
      id: 'full-range',
      icon: '🎹',
      label: 'Toute la gamme',
      description: 'Un simple, un double et un triple dans la même volée',
      ...once((c) => c.hands.some(allMultipliers)),
    },
    {
      id: 'board-tour',
      icon: '🧭',
      label: 'Tour de cible',
      description: 'Avoir touché les 20 numéros',
      ...sum(20, (c) =>
        distinct(c.darts.filter((d) => !isMiss(d) && !isCentre(d)).map((d) => d.sector)),
      ),
    },
    {
      id: 'double-centre',
      icon: '👀',
      label: 'Doublé au centre',
      description: 'Deux fléchettes au centre dans la même volée',
      ...inOneHand(2, isCentre),
    },
    {
      id: 'three-of-a-kind',
      icon: '🎰',
      label: 'Brelan',
      description: 'Trois fléchettes dans le même numéro, même volée',
      ...once((c) => c.hands.some(sameNumber)),
    },
    {
      id: 'twin-triples',
      icon: '🛏️',
      label: 'Lits jumeaux',
      description: 'Deux fois le même triple dans la même volée',
      ...once((c) => c.hands.some(hasTwinTriples)),
    },
    {
      id: 'doubles-game',
      icon: '🎭',
      label: 'Double jeu',
      description: '3 doubles dans une partie',
      ...inOneGame(3, isDouble),
    },
    {
      id: 'centre-25',
      icon: '❤️',
      label: 'Cœur de cible',
      description: '25 fléchettes au centre en carrière',
      ...inCareer(25, isCentre),
    },
    {
      id: 'triples-game',
      icon: '🌧️',
      label: 'Pluie de triples',
      description: '5 triples dans une partie',
      ...inOneGame(5, isTriple),
    },
    {
      id: 'triples-100',
      icon: '🔱',
      label: 'Cent triples',
      description: '100 triples en carrière',
      ...inCareer(100, isTriple),
    },
    {
      id: 'doubles-50',
      icon: '👯',
      label: 'Cinquante doubles',
      description: '50 doubles en carrière',
      ...inCareer(50, isDouble),
    },
    {
      id: 'home-of-20',
      icon: '🏠',
      label: 'La maison du 20',
      description: '25 triples 20 en carrière',
      ...inCareer(25, isTriple20),
    },
    {
      id: 'triple-each-volley',
      icon: '🪜',
      label: 'Un par volée',
      description: 'Au moins un triple à chaque volée d’une partie',
      ...completeGame((game) => game.hands.every((hand) => hand.some(isTriple))),
    },
    {
      id: 'three-triples',
      icon: '🧲',
      label: 'Tir groupé',
      description: 'Trois triples dans la même volée',
      ...inOneHand(3, isTriple),
    },
    {
      id: 'bull-5',
      icon: '🪰',
      label: 'Cinq mouches',
      description: '5 bullseyes en carrière',
      ...inCareer(5, isBullseye),
    },
    {
      id: 'centre-50',
      icon: '💘',
      label: 'Plein cœur',
      description: '50 fléchettes au centre en carrière',
      ...inCareer(50, isCentre),
    },
    {
      id: 'hidden-shanghai',
      icon: '🥢',
      label: 'Shanghai clandestin',
      description: 'Simple, double et triple du même numéro dans une volée de défi',
      ...once((c) => c.hands.some((hand) => sameNumber(hand) && allMultipliers(hand))),
    },
    {
      id: 'all-triples',
      icon: '📚',
      label: 'Collectionneur',
      description: 'Le triple de chacun des 20 numéros',
      ...sum(20, (c) => distinct(c.darts.filter(isTriple).map((d) => d.sector))),
    },
    {
      id: 'triples-250',
      icon: '⚙️',
      label: 'Tripleur en série',
      description: '250 triples en carrière',
      ...inCareer(250, isTriple),
    },
    {
      id: 'doubles-100',
      icon: '💞',
      label: 'Cent doubles',
      description: '100 doubles en carrière',
      ...inCareer(100, isDouble),
    },
    {
      id: 'wide-fan',
      icon: '🪭',
      label: 'Grand éventail',
      description: '12 numéros différents dans une partie, centre compris',
      ...best(12, (c) => top(c.challenges.map((game) => numbersHit(game.darts)))),
    },
    {
      id: 'wall-100',
      icon: '🏚️',
      label: 'Ravalement de façade',
      description: '100 ratés en carrière',
      ...inCareer(100, isMiss),
    },
    {
      id: 'neighbours-100',
      icon: '🏘️',
      label: 'Bon voisinage',
      description: '100 fléchettes dans le 1 ou le 5, les voisins du 20',
      ...inCareer(100, isNextTo20),
    },
    {
      id: 'no-20',
      icon: '🗺️',
      label: 'C’est où, le 20 ?',
      description: 'Une partie entière sans toucher le 20',
      ...completeGame((game) => !game.darts.some(isNumber(20))),
    },
    {
      id: 'overconfident',
      icon: '🦚',
      label: 'Excès de confiance',
      description: 'Deux triples, puis un raté pour finir la volée',
      ...once((c) => c.hands.some(([a, b, last]) => isTriple(a) && isTriple(b) && isMiss(last))),
    },
  ],
  scores: [
    {
      id: 'total-200',
      icon: '✌️',
      label: 'Deux cents',
      description: 'Une partie à 200 ou plus',
      ...reached(200),
    },
    {
      id: 'volley-100',
      icon: '💯',
      label: 'Centaine',
      description: 'Une volée à 100 ou plus',
      ...threwAtLeast(100),
    },
    {
      id: 'total-250',
      icon: '🔥',
      label: 'Deux cent cinquante',
      description: 'Une partie à 250 ou plus',
      ...reached(250),
    },
    {
      id: 'points-10000',
      icon: '💰',
      label: 'Dix mille',
      description: '10 000 points marqués au défi',
      ...sum(10_000, (c) => totals(c).reduce((points, total) => points + total, 0)),
    },
    {
      id: 'total-300',
      icon: '🏔️',
      label: 'Trois cents',
      description: 'Une partie à 300 ou plus',
      ...reached(300),
    },
    {
      id: 'volley-140',
      icon: '☄️',
      label: 'Presque parfait',
      description: 'Une volée à 140 ou plus',
      ...threwAtLeast(140),
    },
    {
      id: 'big',
      icon: '🚀',
      label: 'Grosse artillerie',
      description: `Une partie à ${BIG_SESSION} ou plus`,
      ...reached(BIG_SESSION),
    },
    {
      id: 'volleys-100',
      icon: '🎇',
      label: 'Dix centaines',
      description: '10 volées à 100 ou plus',
      ...sum(10, (c) => c.scores.filter((score) => score >= 100).length),
    },
    {
      id: 'double-100',
      icon: '🎆',
      label: 'Doublé royal',
      description: 'Deux volées à 100 ou plus dans la même partie',
      ...best(2, (c) =>
        top(c.challenges.map(({ scores }) => scores.filter((score) => score >= 100).length)),
      ),
    },
    {
      id: '180',
      icon: '💥',
      label: '180 !',
      description: 'Réussir une volée parfaite',
      bonus: true,
      ...threw(PERFECT_VOLLEY),
    },
    {
      id: 'double-180',
      icon: '🔁',
      label: 'Récidiviste',
      description: 'Deux 180 en carrière',
      bonus: true,
      ...sum(2, (c) => c.scores.filter((score) => score === PERFECT_VOLLEY).length),
    },
  ],
  regularite: [
    {
      id: 'clean',
      icon: '🧼',
      label: 'Sans bavure',
      description: 'Une partie sans aucun raté',
      ...streakOf(1, isClean),
    },
    {
      id: 'crescendo',
      icon: '🎼',
      label: 'Crescendo',
      description: 'Quatre volées, chacune meilleure que la précédente',
      ...completeGame(({ scores }) => scores.every((s, i) => i === 0 || s > scores[i - 1])),
    },
    {
      id: 'darts-50',
      icon: '🧱',
      label: 'Mur intact',
      description: '50 fléchettes de suite sans aucun raté',
      ...best(50, (c) => longestRun(c.darts, (dart) => !isMiss(dart))),
    },
    {
      id: 'metronome',
      icon: '⏱️',
      label: 'Métronome',
      description: '5 défis de suite à 150 ou plus',
      ...streakOf(5, (game) => game.total >= 150),
    },
    {
      id: 'clean-3',
      icon: '✨',
      label: 'Série propre',
      description: '3 défis de suite sans aucun raté',
      ...streakOf(3, isClean),
    },
    {
      id: 'cruise',
      icon: '✈️',
      label: 'Vitesse de croisière',
      description: '3 défis de suite à 200 ou plus',
      ...streakOf(3, (game) => game.total >= 200),
    },
    {
      id: 'carbon-copy',
      icon: '🖨️',
      label: 'Copie conforme',
      description: 'Quatre volées dans un écart de 5 points',
      ...completeGame(({ scores }) => Math.max(...scores) - Math.min(...scores) <= 5),
    },
    {
      id: 'no-waste',
      icon: '♻️',
      label: 'Rien à jeter',
      description: 'Quatre volées à 50 ou plus dans la même partie',
      ...completeGame(({ scores }) => Math.min(...scores) >= 50),
    },
    {
      id: 'clean-5',
      icon: '🫧',
      label: 'Cinq sur cinq',
      description: '5 défis de suite sans aucun raté',
      ...streakOf(5, isClean),
    },
    {
      id: 'swiss-clock',
      icon: '🕰️',
      label: 'Horloge suisse',
      description: '10 défis de suite à 150 ou plus',
      ...streakOf(10, (game) => game.total >= 150),
    },
    {
      id: 'clean-50',
      icon: '🧤',
      label: 'Mains propres',
      description: '50 défis sans aucun raté',
      ...sum(50, (c) => c.challenges.filter(isClean).length),
    },
  ],
  progression: [
    {
      id: 'day-of-grace',
      icon: '🌈',
      label: 'Jour de grâce',
      description: 'Un défi à 100 points au-dessus de sa moyenne',
      ...best(100, (c) => top(selfComparison(totals(c)).map(({ gap }) => gap))),
    },
    {
      id: 'rebound',
      icon: '🏀',
      label: 'Rebond',
      description: 'Marquer 100 points de plus qu’au défi d’avant',
      ...best(100, (c) => top(steps(c))),
    },
    {
      id: 'new-peak',
      icon: '⛰️',
      label: 'Nouveau sommet',
      description: 'Battre son record après au moins 10 défis',
      ...once((c) => selfComparison(totals(c)).some(({ record }) => record)),
    },
    {
      id: 'in-form',
      icon: '📈',
      label: 'En pleine forme',
      description: '5 défis de suite au-dessus de sa moyenne',
      ...best(5, (c) => longestRun(selfComparison(totals(c)), ({ gap }) => gap > 0)),
    },
    {
      id: 'ever-higher',
      icon: '🎈',
      label: 'Toujours plus haut',
      description: 'Battre son record après au moins 50 défis',
      ...once((c) => selfComparison(totals(c), 50).some(({ record }) => record)),
    },
    {
      id: 'new-level',
      icon: '🧗',
      label: 'Cap franchi',
      description: '10 défis de suite, en moyenne 40 points au-dessus de sa moyenne d’avant',
      ...best(40, (c) => bestLeap(totals(c))),
    },
    {
      id: 'rise-5',
      icon: '🚡',
      label: 'Téléphérique',
      description: '5 défis de suite, chacun meilleur que le précédent',
      ...best(5, (c) =>
        c.challenges.length === 0 ? 0 : 1 + longestRun(steps(c), (step) => step > 0),
      ),
    },
    {
      id: 'lift-down',
      icon: '🛗',
      label: 'Ascenseur en panne',
      description: 'Marquer 100 points de moins qu’au défi d’avant',
      ...best(100, (c) => top(steps(c).map((step) => -step))),
    },
    {
      id: 'back-to-earth',
      icon: '🪂',
      label: 'Retour sur terre',
      description:
        'Battre son record après au moins 10 défis, puis finir le suivant sous sa moyenne',
      ...once((c) =>
        selfComparison(totals(c)).some(({ gap }, i, all) => gap < 0 && all[i - 1]?.record),
      ),
    },
  ],
  assiduite: [
    {
      id: 'regular',
      icon: '🎪',
      label: 'Habitué',
      description: '10 défis joués',
      ...sum(10, (c) => c.challenges.length),
    },
    {
      id: 'marathon',
      icon: '🏃',
      label: 'Marathonien',
      description: '50 défis joués',
      ...sum(50, (c) => c.challenges.length),
    },
    {
      id: 'days-20',
      icon: '📅',
      label: 'Vingt jours',
      description: 'Avoir joué 20 jours différents',
      ...playedDays(20),
    },
    {
      id: 'months-6',
      icon: '🗓️',
      label: 'Six mois',
      description: 'Avoir joué pendant 6 mois différents',
      ...sum(6, (c) => distinct(c.moments.map((m) => m.month))),
    },
    {
      id: 'games-100',
      icon: '🪖',
      label: 'Centurion',
      description: '100 parties, tous jeux confondus',
      ...playedGames(100),
    },
    {
      id: 'challenges-100',
      icon: '🎳',
      label: 'Cent défis',
      description: '100 défis joués',
      ...sum(100, (c) => c.challenges.length),
    },
    {
      id: 'days-50',
      icon: '⛺',
      label: 'Cinquante jours',
      description: 'Avoir joué 50 jours différents',
      ...playedDays(50),
    },
    {
      id: 'weeks-10',
      icon: '⚓',
      label: 'Fidèle au poste',
      description: 'Au moins une partie par semaine, 10 semaines de suite',
      ...best(10, weeksInARow),
    },
    {
      id: 'lunch-10',
      icon: '🥪',
      label: 'Pause déjeuner',
      description: '10 parties entre midi et 14 h',
      ...sum(10, (c) => c.moments.filter(({ hour }) => hour === 12 || hour === 13).length),
    },
    {
      id: 'marathon-day',
      icon: '🥵',
      label: 'Journée marathon',
      description: '7 parties le même jour',
      ...best(7, (c) => mostRepeated(c.moments.map((m) => m.day))),
    },
    {
      id: 'full-week',
      icon: '🖐️',
      label: 'Semaine pleine',
      description: 'Jouer 5 jours de la même semaine',
      ...best(5, weekdaysPlayed),
    },
    {
      id: 'games-200',
      icon: '🏛️',
      label: 'Pilier',
      description: '200 parties, tous jeux confondus',
      ...playedGames(200),
    },
    {
      id: 'games-300',
      icon: '🗿',
      label: 'Monument',
      description: '300 parties, tous jeux confondus',
      ...playedGames(300),
    },
  ],
  duels: [
    {
      id: 'hold-up',
      icon: '🦹',
      label: 'Hold-up',
      description: 'Gagner un défi en prenant la tête à la dernière volée',
      ...wonChallenge((match) => lateDeficit(match) > 0),
    },
    {
      id: 'trophy-hunt',
      icon: '🗡️',
      label: 'Tableau de chasse',
      description: 'Avoir battu 10 joueurs différents au défi',
      ...sum(10, (c) =>
        distinct(
          c.challengeContests.flatMap(({ mine, others }) =>
            others.filter((other) => other.total < mine.total).map((other) => other.player_id),
          ),
        ),
      ),
    },
    {
      id: 'wins-10',
      icon: '🥇',
      label: 'Dix victoires',
      description: '10 défis gagnés',
      ...sum(10, (c) => challengeWins(c).length),
    },
    {
      id: 'wins-day',
      icon: '🌞',
      label: 'Jour de gloire',
      description: '3 victoires le même jour, tous jeux confondus',
      ...best(3, (c) =>
        mostRepeated(
          c.contests.filter((m) => m.result === 1).map((m) => momentOf(m.mine.created_at).day),
        ),
      ),
    },
    {
      id: 'good-loser',
      icon: '🎩',
      label: 'Beau perdant',
      description: 'Perdre un défi avec 200 points ou plus',
      ...once((c) => c.challengeContests.some((m) => m.result === -1 && m.mine.total >= 200)),
    },
    {
      id: 'big-table',
      icon: '🍽️',
      label: 'Grande tablée',
      description: 'Gagner un défi à 6 joueurs ou plus',
      ...wonChallenge((match) => match.others.length >= 5),
    },
    {
      id: 'outsider',
      icon: '🥊',
      label: 'Outsider',
      description: 'Gagner un défi en étant mené après chacune des trois premières volées',
      ...wonChallenge(trailedUntilLast),
    },
    {
      id: 'wire-to-wire',
      icon: '🚩',
      label: 'De bout en bout',
      description: 'En tête après chaque volée d’un défi, à 4 joueurs ou plus',
      ...wonChallenge((match) => match.others.length >= 3 && ledThroughout(match)),
    },
    {
      id: 'photo-finish',
      icon: '📸',
      label: 'Photo-finish',
      description: 'Gagner un défi de 3 points ou moins',
      ...wonChallenge((match) => match.margin <= 3),
    },
    {
      id: 'landslide',
      icon: '🚜',
      label: 'Balade de santé',
      description: 'Gagner un défi avec 100 points d’avance',
      ...wonChallenge((match) => match.margin >= 100),
    },
    {
      id: 'wins-in-a-row',
      icon: '🍀',
      label: 'Quatre à la suite',
      description: '4 défis gagnés d’affilée',
      ...best(4, (c) => longestRun(c.challengeContests, (m) => m.result === 1)),
    },
    {
      id: 'comeback',
      icon: '🪃',
      label: 'Remontada',
      description: 'Gagner un défi après 50 points de retard avant la dernière volée',
      ...wonChallenge((match) => lateDeficit(match) >= 50),
    },
    {
      id: 'duels-10',
      icon: '🤺',
      label: 'Duelliste',
      description: '10 duels gagnés',
      ...sum(10, (c) => c.duels.reduce((wins, duel) => wins + duel.wins, 0)),
    },
    {
      id: 'revenge',
      icon: '⚔️',
      label: 'Revanche',
      description: 'Gagner un duel après 3 défaites de suite contre le même joueur',
      ...once((c) => tookRevenge(c.contests, 3)),
    },
    {
      id: 'nemesis',
      icon: '😈',
      label: 'Bête noire',
      description: `${NEMESIS_WINS} victoires contre un même joueur`,
      ...sum(NEMESIS_WINS, (c) => top(c.duels.map((duel) => duel.wins))),
    },
    {
      id: 'untouchable',
      icon: '👑',
      label: 'Intouchable',
      description: 'Mener tous ses face-à-face, au moins une fois',
      ...once((c) => ledEveryDuel(c.contests)),
    },
    {
      id: 'win-300',
      icon: '🌋',
      label: 'Victoire au sommet',
      description: 'Gagner un défi avec 300 points ou plus',
      ...wonChallenge((match) => match.mine.total >= 300),
    },
    {
      id: 'win-double',
      icon: '🛞',
      label: 'Rouleau compresseur',
      description: 'Gagner un défi avec le double du deuxième',
      ...wonChallenge(({ mine, margin }) => mine.total >= 2 * (mine.total - margin)),
    },
    {
      id: 'wins-50',
      icon: '🦁',
      label: 'Cinquante victoires',
      description: '50 défis gagnés',
      ...sum(50, (c) => challengeWins(c).length),
    },
    {
      id: 'lost-100',
      icon: '🎬',
      label: 'Tout ça pour ça',
      description: 'Perdre un défi malgré une volée à 100 ou plus',
      ...lostChallenge(({ mine }) => bestVolley(mine.darts) >= 100),
    },
    {
      id: 'crushed',
      icon: '🫓',
      label: 'Rouleau compressé',
      description: 'Perdre un défi avec la moitié des points du vainqueur, ou moins',
      ...lostChallenge(({ mine, margin }) => 2 * mine.total <= mine.total - margin),
    },
    {
      id: 'low-cost',
      icon: '🏷️',
      label: 'Victoire low cost',
      description: 'Gagner un défi avec moins de 130 points',
      ...wonChallenge((match) => match.mine.total < 130),
    },
    {
      id: 'second-10',
      icon: '🚲',
      label: 'Éternel second',
      description: 'Finir 10 défis à la deuxième place, à 3 joueurs ou plus',
      ...sum(10, (c) => crowded(c).filter((match) => ahead(match) === 1).length),
    },
    {
      id: 'last-10',
      icon: '🔦',
      label: 'Fermer la marche',
      description: 'Finir 10 défis à la dernière place, à 3 joueurs ou plus',
      ...sum(10, (c) => crowded(c).filter((match) => ahead(match) === match.others.length).length),
    },
    {
      id: 'open-doors',
      icon: '🚪',
      label: 'Portes ouvertes',
      description: 'S’être fait battre par 10 joueurs différents au défi',
      ...sum(10, (c) =>
        distinct(
          c.challengeContests.flatMap(({ mine, others }) =>
            others.filter((other) => other.total > mine.total).map((other) => other.player_id),
          ),
        ),
      ),
    },
    {
      id: 'shaky-hand',
      icon: '🍮',
      label: 'La main qui tremble',
      description: 'Perdre 5 défis en étant en tête avant la dernière volée',
      ...sum(5, (c) => challengeLosses(c).filter((match) => lateDeficit(match) < 0).length),
    },
    {
      id: 'losses-day',
      icon: '☔',
      label: 'Mauvaise journée',
      description: '5 défis perdus le même jour',
      ...best(5, (c) =>
        mostRepeated(challengeLosses(c).map((m) => momentOf(m.mine.created_at).day)),
      ),
    },
    {
      id: 'desert',
      icon: '🐪',
      label: 'Traversée du désert',
      description: '10 défis perdus d’affilée',
      ...best(10, (c) => longestRun(c.challengeContests, (m) => m.result === -1)),
    },
    {
      id: 'punching-ball',
      icon: '🤕',
      label: 'Punching-ball',
      description: '5 duels perdus contre un même joueur',
      ...sum(5, (c) => top(c.duels.map((duel) => duel.losses))),
    },
  ],
  jeux: [
    {
      id: 'fletanque-win',
      icon: '🍹',
      label: 'Bien placé',
      description: 'Gagner une flétanque',
      ...winsAt('fletanque', 1),
    },
    {
      id: 'games-4',
      icon: '🧩',
      label: 'Touche-à-tout',
      description: 'Jouer à 4 jeux différents',
      ...sum(4, (c) => c.gameKinds.size),
    },
    {
      id: 'shanghai-win',
      icon: '🐉',
      label: 'Maître de Shanghai',
      description: 'Gagner un Shanghai',
      ...winsAt('shanghai', 1),
    },
    {
      id: 'games-3-wins',
      icon: '🃏',
      label: 'Polyvalent',
      description: 'Gagner à 3 jeux différents',
      ...sum(3, (c) => distinct(c.contests.filter((m) => m.result === 1).map((m) => m.game))),
    },
    {
      id: 'shanghai-100',
      icon: '🏮',
      label: 'Cent à Shanghai',
      description: '100 points ou plus dans un Shanghai',
      ...best(100, (c) =>
        top(c.games.filter((game) => game.mode === 'shanghai').map((game) => game.total)),
      ),
    },
    {
      id: 'shanghai-3-wins',
      icon: '🐲',
      label: 'Trois Shanghai',
      description: '3 Shanghai gagnés',
      ...winsAt('shanghai', 3),
    },
    {
      id: 'fletanque-3-wins',
      icon: '🐷',
      label: 'Roi du cochonnet',
      description: '3 flétanques gagnées',
      ...winsAt('fletanque', 3),
    },
    {
      id: 'cricket-win',
      icon: '🦗',
      label: 'Tout fermé',
      description: 'Gagner un Cricket',
      ...winsAt('cricket', 1),
    },
    {
      id: 'killer-win',
      icon: '🔪',
      label: 'Dernier debout',
      description: 'Gagner un Killer',
      ...winsAt('killer', 1),
    },
    {
      id: 'powers-win',
      icon: '🪄',
      label: 'Pleins pouvoirs',
      description: 'Gagner un défi à pouvoirs',
      ...winsAt('pouvoirs', 1),
    },
  ],
  tournois: [
    {
      id: 'tournament-in',
      icon: '🎟️',
      label: 'Engagé',
      description: 'Participer à un tournoi',
      ...reachedStage('engage'),
    },
    {
      id: 'tournament-bracket',
      icon: '🎖️',
      label: 'Qualifié',
      description: 'Sortir des poules d’un tournoi',
      ...reachedStage('qualifie'),
    },
    {
      id: 'tournament-final',
      icon: '🥈',
      label: 'Finaliste',
      description: 'Jouer la finale d’un tournoi',
      ...reachedStage('finaliste'),
    },
    {
      id: 'tournament-win',
      icon: '🏆',
      label: 'Champion',
      description: 'Gagner un tournoi',
      ...reachedStage('champion'),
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
    clue: {
      shelf: 'tournois',
      text: 'La page que personne ne trouve, écrite au tableau des scores.',
    },
    ...once((c) =>
      c.challenges.some(
        ({ total, created_at }) =>
          total === MISSING_TOTAL ||
          (total === EMPTY_TOTAL && Date.parse(created_at) >= Date.parse(MORE_SECRETS_SINCE)),
      ),
    ),
  },
  {
    id: 'secret-air',
    icon: '🌬️',
    label: 'Courant d’air',
    description: 'Trois ratés dans la même volée',
    since: SECRETS_SINCE,
    clue: { shelf: 'regularite', text: 'Trois fois le mur, pas une fois la cible.' },
    ...once((c) => c.hands.some(isBlank)),
  },
  {
    id: 'secret-breakfast',
    icon: '🥐',
    label: 'Petit déjeuner',
    description: 'Un 20, un 5 et un 1 dans la même volée',
    since: SECRETS_SINCE,
    clue: {
      shelf: 'scores',
      text: 'Trois voisins tout en haut de la cible : un seul était le bon.',
    },
    ...once((c) => c.hands.some(isBreakfast)),
  },
  {
    id: 'secret-42',
    icon: '🐬',
    label: 'La réponse',
    description: 'Une volée à 42',
    since: SECRETS_SINCE,
    clue: {
      shelf: 'precision',
      text: 'La réponse à la vie, à l’univers et au reste, en une volée.',
    },
    ...threw(42),
  },
  {
    id: 'secret-69',
    icon: '😏',
    label: 'Nice',
    description: 'Une volée à 69',
    since: SECRETS_SINCE,
    clue: { shelf: 'scores', text: 'Un nombre qui fait sourire tout l’open space.' },
    ...threw(69),
  },
  {
    id: 'secret-33',
    icon: '🩺',
    label: 'Dites 33',
    description: 'Une volée à 33',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'precision', text: 'Ce que le médecin te fait répéter.' },
    ...threw(33),
  },
  {
    id: 'secret-mirror',
    icon: '🪞',
    label: 'Miroir',
    description: 'Un total à trois chiffres qui se lit dans les deux sens',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'progression', text: 'Un total qui se regarde dans la glace.' },
    ...once((c) => totals(c).some((t) => t >= 100 && Math.floor(t / 100) === t % 10)),
  },
  {
    id: 'secret-roller-coaster',
    icon: '🎢',
    label: 'Montagnes russes',
    description: 'Une volée à 90 ou plus et une à 20 ou moins dans la même partie',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'regularite', text: 'Très haut, très bas, dans la même partie.' },
    ...completeGame(({ scores }) => Math.max(...scores) >= 90 && Math.min(...scores) <= 20),
  },
  {
    id: 'secret-tentacles',
    icon: '🐙',
    label: 'Tentacules',
    description: 'Deux 8 dans la même partie',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'jeux', text: 'Un animal à huit bras, deux fois.' },
    ...inOneGame(2, isNumber(8)),
  },
  {
    id: 'secret-km-21',
    icon: '👟',
    label: 'Kilomètre 21',
    description: '21 parties dans le même mois',
    since: MORE_SECRETS_SINCE,
    clue: {
      shelf: 'assiduite',
      text: 'La distance d’un semi-marathon, en parties, avant la fin du mois.',
    },
    ...once((c) => mostRepeated(c.moments.map((m) => m.month)) >= 21),
  },
  {
    id: 'secret-three',
    icon: '🤏',
    label: 'Trois fois rien',
    description: 'Une volée à 3 points',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'progression', text: 'Moins que ça, c’est le mur.' },
    ...threw(3),
  },
  {
    id: 'secret-unfair',
    icon: '😤',
    label: 'C’est pas juste !',
    description: 'Perdre un défi de 3 points ou moins',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'duels', text: 'S’incliner d’un cheveu.' },
    ...once((c) => c.challengeContests.some((m) => m.result === -1 && m.margin >= -3)),
  },
  {
    id: 'secret-copy-paste',
    icon: '📋',
    label: 'Copier-coller',
    description: 'Le même total deux défis de suite',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'jeux', text: 'Ctrl+C, Ctrl+V, d’un défi à l’autre.' },
    ...once((c) => totals(c).some((total, i, all) => i > 0 && total === all[i - 1])),
  },
  {
    id: 'secret-under-control',
    icon: '👔',
    label: 'Sous contrôle',
    description: 'Trois 16 dans la même partie',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'tournois', text: 'César le dit, à toi de le toucher, encore et encore.' },
    ...inOneGame(3, isNumber(16)),
  },
  {
    id: 'secret-slow-180',
    icon: '🐌',
    label: '180 en quatre fois',
    description: 'Une partie à 180 tout rond',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'tournois', text: 'Le score parfait, sans se presser.' },
    ...once((c) => totals(c).includes(PERFECT_VOLLEY)),
  },
  {
    id: 'secret-tie',
    icon: '🤝',
    label: 'Ex æquo',
    description: 'Finir un défi à égalité en tête',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'duels', text: 'Personne n’a gagné, personne n’a perdu.' },
    ...once((c) => c.challengeContests.some((m) => m.margin === 0)),
  },
  {
    id: 'secret-early-bird',
    icon: '☕',
    label: 'Avant le café',
    description: 'Une partie avant 9 h',
    since: MORE_SECRETS_SINCE,
    clue: { shelf: 'assiduite', text: 'La cible se lève tôt, elle aussi.' },
    ...once((c) => c.moments.some((m) => m.hour < 9)),
  },
  {
    id: 'secret-66',
    icon: '🌌',
    label: 'Ordre 66',
    description: 'Une volée à 66',
    since: THIRD_SECRETS_SINCE,
    clue: {
      shelf: 'duels',
      text: 'Un ordre donné il y a longtemps, dans une galaxie très lointaine.',
    },
    ...threw(66),
  },
  {
    id: 'secret-7',
    icon: '🕶️',
    label: 'Permis de viser',
    description: 'Une volée à 7',
    since: THIRD_SECRETS_SINCE,
    clue: { shelf: 'precision', text: 'Un matricule d’agent secret, sans ses deux zéros.' },
    ...threw(7),
  },
  {
    id: 'secret-slide',
    icon: '🛝',
    label: 'Toboggan',
    description: 'Quatre volées, chacune moins bonne que la précédente',
    since: THIRD_SECRETS_SINCE,
    clue: {
      shelf: 'regularite',
      text: 'Au square, on y monte pour redescendre. Ici, on redescend seulement.',
    },
    ...completeGame(({ scores }) => scores.every((s, i) => i === 0 || s < scores[i - 1])),
  },
  {
    id: 'secret-encore',
    icon: '🦜',
    label: 'Bis repetita',
    description: 'Deux volées de suite au même score, au-dessus de zéro',
    since: THIRD_SECRETS_SINCE,
    clue: { shelf: 'jeux', text: 'Comme un perroquet, d’une volée à l’autre.' },
    ...once((c) =>
      c.challenges.some(({ scores }) =>
        scores.some((s, i) => i > 0 && s > 0 && s === scores[i - 1]),
      ),
    ),
  },
  {
    id: 'secret-train',
    icon: '🚂',
    label: 'Petit train',
    description: 'Trois numéros qui se suivent dans la même volée',
    since: THIRD_SECRETS_SINCE,
    clue: {
      shelf: 'progression',
      text: 'Trois wagons bien accrochés, peu importe l’ordre d’arrivée.',
    },
    ...once((c) => c.hands.some(isStraight)),
  },
  {
    id: 'secret-123',
    icon: '🧮',
    label: 'Un, deux, trois',
    description: 'Une partie à 123 tout rond',
    since: THIRD_SECRETS_SINCE,
    clue: { shelf: 'scores', text: 'On apprend à compter comme ça.' },
    ...once((c) => totals(c).includes(123)),
  },
  {
    id: 'secret-colander',
    icon: '🕳️',
    label: 'Passoire',
    description: '6 ratés dans la même partie',
    since: FOURTH_SECRETS_SINCE,
    clue: { shelf: 'precision', text: 'Un ustensile de cuisine : la moitié passe à travers.' },
    ...inOneGame(6, isMiss),
  },
  {
    id: 'secret-tip',
    icon: '🪙',
    label: 'Pourboire',
    description: 'Une volée à 9 points ou moins, sans aucun raté',
    since: FOURTH_SECRETS_SINCE,
    clue: {
      shelf: 'scores',
      text: 'Trois fléchettes sur la cible, et à peine de quoi payer le café.',
    },
    ...once((c) => c.hands.some((hand) => !hand.some(isMiss) && sessionTotal(hand) <= 9)),
  },
  {
    id: 'secret-false-start',
    icon: '🚦',
    label: 'Faux départ',
    description: 'La première fléchette de la partie au mur',
    since: FOURTH_SECRETS_SINCE,
    clue: { shelf: 'assiduite', text: 'Ça commence mal, et ça commence tout de suite.' },
    ...completeGame((game) => isMiss(game.darts[0])),
  },
  {
    id: 'secret-last-word',
    icon: '🎤',
    label: 'Le mot de la fin',
    description: 'Perdre un défi de 20 points ou moins, la dernière fléchette au mur',
    since: FOURTH_SECRETS_SINCE,
    clue: { shelf: 'duels', text: 'Il suffisait de toucher la cible une dernière fois.' },
    ...lostChallenge(
      ({ mine, margin }) =>
        margin >= -20 &&
        mine.darts.length === DARTS_PER_SESSION &&
        isMiss(mine.darts[DARTS_PER_SESSION - 1]),
    ),
  },
  {
    id: 'secret-basic',
    icon: '🍞',
    label: 'Simple, basique',
    description: 'Une partie entière sans un double ni un triple',
    since: FOURTH_SECRETS_SINCE,
    clue: { shelf: 'regularite', text: 'Douze fléchettes, et pas une pour faire des folies.' },
    ...completeGame((game) => game.darts.every((dart) => isMiss(dart) || dart.mult === 1)),
  },
  {
    id: 'secret-golf',
    icon: '⛳',
    label: 'Score de golf',
    description: 'Une partie entière à moins de 80 points',
    since: FOURTH_SECRETS_SINCE,
    clue: { shelf: 'progression', text: 'Un sport où le plus petit score gagne. Pas celui-ci.' },
    ...completeGame((game) => game.total < 80),
  },
]

/** Ce que les défis du joueur ne disent pas : ses autres parties, ses adversaires, ses tournois. */
export type LeagueLife = Omit<CareerInput, 'sessions'>
const NOTHING_ELSE: LeagueLife = { playerId: '', games: [], tournaments: [] }

/** Le trophée d'une règle, mesuré sur cette carrière. */
function judge({ target, measure, adds = false, ...rule }: Rule, family: Family, career: Career) {
  const value = measure(career)
  const earned = value >= target
  const badge: Badge = { ...rule, family, earned }
  if (!earned && target > 1) {
    badge.progress = { now: Math.max(0, Math.floor(value)), target, adds }
  }
  return badge
}

/** Tous les trophées d'une étagère, bonus mis à part. */
export const shelfOf = (badges: Badge[], family: Family) =>
  badges.filter((badge) => badge.family === family && !badge.bonus)

export const isShelfDone = (badges: Badge[], family: Family) =>
  shelfOf(badges, family).every((badge) => badge.earned)

/** Trophées du joueur, tous listés — `earned` dit lesquels sont débloqués. */
export function computeBadges(
  sessions: ChallengeSession[],
  life: LeagueLife = NOTHING_ELSE,
): Badge[] {
  const input = { sessions, ...life }
  const career = careerOf(input)
  const visible = FAMILIES.flatMap(({ id }) =>
    id === 'secrets' ? [] : RULES[id].map((rule) => judge(rule, id, career)),
  )
  const since = new Map(
    [...new Set(SECRETS.map((rule) => rule.since))].map((date) => [date, careerOf(input, date)]),
  )
  const secrets = SECRETS.map(({ since: date, clue, ...rule }): Badge => {
    const { progress: _, ...badge } = judge(rule, 'secrets', since.get(date)!)
    if (badge.earned) return { ...badge, secret: true }
    const { shelf, text } = clue
    return {
      ...badge,
      secret: true,
      clue: { shelf, text: isShelfDone(visible, shelf) ? text : null },
    }
  })
  return [...visible, ...secrets]
}
