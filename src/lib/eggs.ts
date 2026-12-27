// Les clins d'œil cachés de l'écran de partie : une volée ou un joueur les
// déclenche, chacun au plus une fois par partie. Ils ne touchent jamais au score.
//
// Ceux des joueurs reprennent les personnalités de powers.ts, passions et manies
// seulement : ni alcool, ni physique, ni origine, ni engagement syndical.

import { BOARD_MM } from './realBoard'
import { DARTS_PER_VOLLEY, type Dart, sessionTotal } from './scoring'
import type { Tune } from './sound'

/** Ce que fait le plateau 3D pendant le clin d'œil. */
export type Prank = 'fuite' | 'panne' | 'secousse' | 'roulade' | 'disco' | 'flashs'

export interface Egg {
  id: string
  kicker: string
  title: string
  /** La réplique, affichée et dite par l'annonceur. */
  line: string
  sprites?: { glyphs: string[]; motion: 'traverse' | 'pluie' | 'monte' }
  prank?: Prank
  /** Entrée du carton : par défaut il rebondit. */
  look?: 'glitch' | 'frappe' | 'tampon'
  sound?: Tune
}

/** Une volée de trois fléchettes qui vient de s'achever. */
export interface VolleyMoment {
  volley: Dart[]
  player: string
  matchId: string
  /** Rang de cette volée pour ce joueur, à partir de 0. */
  index: number
  /** Dernière volée du joueur dans la partie, quand elle est connue d'avance. */
  last: boolean
  /** Total du joueur au défi, cette volée comprise ; null dans les autres jeux. */
  total: number | null
  /** Total de la volée précédente, jouée par un autre ; null s'il n'y en a pas. */
  previous: number | null
  /** Il vient de prendre la tête, seul. */
  tookLead: boolean
  /** Il est dernier, seul. */
  trailing: boolean
}

/** Ce qu'une volée change au classement de la partie ; `before` est le score du tireur avant elle. */
export function standing(totals: number[], rank: number, before: number) {
  const others = totals.filter((_, i) => i !== rank)
  if (others.length === 0) return { tookLead: false, trailing: false }
  const best = Math.max(...others)
  return {
    tookLead: totals[rank] > best && before <= best,
    trailing: totals[rank] < Math.min(...others),
  }
}

interface Rule {
  egg: Egg
  when: (moment: VolleyMoment) => boolean
}

const misses = (volley: Dart[]) => volley.filter((dart) => dart.sector === 0).length

/** S20, S5 et S1, dans le désordre : le « bed and breakfast » des fléchettes anglaises. */
export const isBreakfast = (volley: Dart[]) =>
  volley.length === DARTS_PER_VOLLEY &&
  volley.every((dart) => dart.mult === 1) &&
  volley
    .map((dart) => dart.sector)
    .sort((a, b) => a - b)
    .join() === '1,5,20'

export const isBlank = (volley: Dart[]) =>
  volley.length === DARTS_PER_VOLLEY && misses(volley) === DARTS_PER_VOLLEY

/** Total introuvable au défi. */
export const MISSING_TOTAL = 404

const WIRE_MM = 2
const RINGS = [
  BOARD_MM.bull,
  BOARD_MM.tripleIn,
  BOARD_MM.tripleOut,
  BOARD_MM.doubleIn,
  BOARD_MM.doubleOut,
]

/** La fléchette a frôlé un fil. Sans point d'impact, un double en tient lieu. */
export function grazesWire({ sector, mult, x, y }: Dart): boolean {
  if (sector === 0) return false
  if (x === undefined || y === undefined) return mult === 2
  const r = Math.hypot(x, y)
  if (RINGS.some((ring) => Math.abs(r - ring) < WIRE_MM)) return true
  if (r < BOARD_MM.bull) return false
  const step = Math.PI / 10
  const turns = Math.atan2(x, y) / step - 0.5
  return Math.abs(turns - Math.round(turns)) * step * r < WIRE_MM
}

const SCORE_RULES: Rule[] = [
  {
    when: ({ total }) => total === MISSING_TOTAL,
    egg: {
      id: '404',
      kicker: 'Erreur 404',
      title: 'Introuvable',
      line: 'La cible demandée n’existe pas, ou plus.',
      prank: 'fuite',
      look: 'glitch',
      sound: { notes: [880, 220, 660, 165, 110], wave: 'sawtooth', step: 0.09 },
    },
  },
  {
    when: ({ volley }) => isBlank(volley),
    egg: {
      id: 'courant-air',
      kicker: 'Trois ratés',
      title: 'Courant d’air',
      line: 'Le mur remercie pour cette délicate attention.',
      prank: 'panne',
      sound: { notes: [4200, 4200, 4200, 0, 0, 0, 4200, 4200, 4200], wave: 'sine', step: 0.07 },
    },
  },
  {
    when: ({ volley }) => isBreakfast(volley),
    egg: {
      id: 'petit-dejeuner',
      kicker: '20, 5 et 1',
      title: 'Petit déjeuner',
      line: 'La formule complète à 26, servie en salle.',
      sprites: { glyphs: ['🥐', '☕', '🍓'], motion: 'pluie' },
      sound: { notes: [523, 659, 784, 659, 1047], wave: 'triangle', step: 0.13 },
    },
  },
  {
    when: ({ volley }) => sessionTotal(volley) === 42,
    egg: {
      id: 'reponse',
      kicker: '42',
      title: 'La réponse',
      line: 'À la grande question sur la vie, l’univers et les fléchettes.',
      sprites: { glyphs: ['🐬', '🚀', '🪐'], motion: 'monte' },
      sound: { notes: [262, 392, 523, 784, 1047], wave: 'sine', step: 0.16 },
    },
  },
  {
    when: ({ volley }) => sessionTotal(volley) === 69,
    egg: {
      id: 'nice',
      kicker: '69',
      title: 'Nice.',
      line: 'Soixante-neuf. On reste professionnels.',
      prank: 'disco',
      sound: { notes: [349, 330, 294, 349, 262], wave: 'sawtooth', step: 0.17 },
    },
  },
]

/** Un clin d'œil par joueur, repéré par son nom dans la ligue. */
const PLAYER_RULES: Record<string, Rule> = {
  'adrien l': {
    when: ({ volley }) => sessionTotal(volley) < 20,
    egg: {
      id: 'adrien-l',
      kicker: 'L’écrivain',
      title: 'Réécriture',
      line: 'Chapitre 4. La fléchette hésita, puis changea d’histoire.',
      look: 'frappe',
      sound: { notes: [1800, 1500, 1800, 1650, 1800, 1500], wave: 'square', step: 0.08 },
    },
  },
  'adrien w': {
    when: ({ volley }) => volley.some((dart) => dart.sector === 8),
    egg: {
      id: 'adrien-w',
      kicker: 'Le 8, forcément',
      title: 'Tentacules',
      line: 'Huit bras, et toujours une seule fléchette à la fois.',
      sprites: { glyphs: ['🐙'], motion: 'monte' },
      prank: 'secousse',
    },
  },
  alois: {
    when: ({ index }) => index === 0,
    egg: {
      id: 'alois',
      kicker: 'Avant de continuer',
      title: 'Une question ?',
      line: 'Une seule. Enfin, trois. Quatre avec celle-ci.',
      sprites: { glyphs: ['❓', '🤔', '✋'], motion: 'pluie' },
    },
  },
  baptiste: {
    when: ({ volley }) => misses(volley) > 0,
    egg: {
      id: 'baptiste',
      kicker: 'Service des plaintes',
      title: 'Réclamation',
      line: 'Dossier numéro 1284. La cible a bougé, c’est certain.',
      look: 'tampon',
      prank: 'secousse',
    },
  },
  cesar: {
    when: ({ volley }) => volley.some((dart) => dart.sector === 16),
    egg: {
      id: 'cesar',
      kicker: 'Le 16, évidemment',
      title: 'Sous contrôle',
      line: 'Tout était prévu. Même cette fléchette.',
      sprites: { glyphs: ['👔', '✅'], motion: 'pluie' },
    },
  },
  claire: {
    when: ({ volley }) => misses(volley) > 0,
    egg: {
      id: 'claire',
      kicker: 'Ticket ouvert',
      title: 'Bug détecté',
      line: 'Reproductible à chaque volée. Un dinosaure est sur le coup.',
      sprites: { glyphs: ['🦖', '🦕'], motion: 'traverse' },
      prank: 'secousse',
    },
  },
  greg: {
    when: ({ volley }) => volley.some((dart) => dart.mult === 3 && dart.sector >= 15),
    egg: {
      id: 'greg',
      kicker: 'Triple',
      title: 'Le Puissant',
      line: 'La cible demande à souffler une minute.',
      prank: 'secousse',
      look: 'tampon',
    },
  },
  lea: {
    when: ({ volley }) => sessionTotal(volley) >= 60,
    egg: {
      id: 'lea',
      kicker: 'Fashion week',
      title: 'Défilé',
      line: 'Trois pièces, coupe ajustée, tombé impeccable.',
      sprites: { glyphs: ['👠', '📸', '👜'], motion: 'pluie' },
      prank: 'flashs',
    },
  },
  martin: {
    when: ({ trailing, index }) => trailing && index > 0,
    egg: {
      id: 'martin',
      kicker: 'Dernier, pour l’instant',
      title: 'C’est pas juste !',
      line: 'Il demande la vidéo, l’arbitre et un recomptage.',
      prank: 'roulade',
      look: 'tampon',
    },
  },
  mathieu: {
    when: ({ volley }) => volley.some(grazesWire),
    egg: {
      id: 'mathieu',
      kicker: 'Au ras du fil',
      title: 'À la corde',
      line: 'Un millimètre de plus et c’était le bac à gravier.',
      sprites: { glyphs: ['🏎️', '🏁'], motion: 'traverse' },
    },
  },
  melissa: {
    when: ({ last }) => last,
    egg: {
      id: 'melissa',
      kicker: 'Dernière volée',
      title: 'Kilomètre 21',
      line: 'Quatre volées étaient prévues. Quelqu’un peut l’arrêter ?',
      sprites: { glyphs: ['🏃‍♀️', '👟'], motion: 'traverse' },
    },
  },
  olivier: {
    when: ({ tookLead, index }) => tookLead && index > 0,
    egg: {
      id: 'olivier',
      kicker: 'Prise de pouvoir',
      title: 'But !',
      line: 'Premier aux fléchettes, comme au baby.',
      sprites: { glyphs: ['⚽', '🏆'], motion: 'pluie' },
    },
  },
  privel: {
    when: ({ volley }) => misses(volley) > 0,
    egg: {
      id: 'privel',
      kicker: 'Carton jaune',
      title: 'Faute !',
      line: 'Personne ne l’a touché. Il demande quand même la vidéo.',
      sprites: { glyphs: ['🟨'], motion: 'pluie' },
      prank: 'roulade',
    },
  },
  romain: {
    when: ({ volley, previous }) => {
      const gap = previous === null ? -1 : sessionTotal(volley) - previous
      return gap >= 0 && gap <= 15
    },
    egg: {
      id: 'romain',
      kicker: 'Dans la roue',
      title: 'Aspiration',
      line: 'Bien au chaud derrière, et ça déboîte sur la ligne.',
      sprites: { glyphs: ['🚴', '🚴', '🚴'], motion: 'traverse' },
    },
  },
  thomas: {
    when: ({ volley }) =>
      volley.some(
        (dart, i) => dart.sector > 0 && volley.findIndex((d) => d.sector === dart.sector) < i,
      ),
    egg: {
      id: 'thomas',
      kicker: 'Contrôle des titres',
      title: 'Ticket refusé',
      line: 'Deux fois le même numéro, un seul trajet payé.',
      sprites: { glyphs: ['🎫'], motion: 'pluie' },
      look: 'tampon',
    },
  },
}

/** « Aloïs » → « alois » : le nom de la ligue, sans accents ni casse. */
const keyOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

/** Une partie sur trois : assez rare pour rester une surprise. */
export const PLAYER_EGG_ODDS = 3

/** Tiré de la partie et du joueur : un rechargement ne rejoue pas les dés. */
export function feelsLucky(matchId: string, player: string): boolean {
  let hash = 2166136261
  for (const char of `${matchId}:${keyOf(player)}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0
  }
  return (hash >>> 8) % PLAYER_EGG_ODDS === 0
}

/** Le clin d'œil que mérite cette volée, s'il y en a un et qu'il n'a pas encore été joué. */
export function eggFor(moment: VolleyMoment, played: ReadonlySet<string>): Egg | null {
  if (moment.volley.length !== DARTS_PER_VOLLEY) return null
  const fits = ({ egg, when }: Rule) => !played.has(egg.id) && when(moment)
  const score = SCORE_RULES.find(fits)
  if (score) return score.egg
  const own = PLAYER_RULES[keyOf(moment.player)]
  return own && fits(own) && feelsLucky(moment.matchId, moment.player) ? own.egg : null
}
