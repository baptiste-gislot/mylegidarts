// Ce que la collection débloque, en plus des fléchettes rares : un trophée
// précis donne un titre ou un effet d'impact, une étagère finie une cible, un
// palier une entrée ou un sacre. Le tout forme la panoplie du joueur.

import { type Badge, FAMILIES, type Family } from './badges'
import { type Collection, percentLabel } from './collection'
import { type DartSkin, RARES } from './dartSkins'

/** Ce qu'on lit sur une pièce que personne n'a à gagner. */
export const OFFERED = 'Offert à tous'

/** Ce qu'il faut pour gagner une récompense ; « offert » : rien. */
export type Condition = 'offert' | { badge: string } | { shelf: Family } | { percent: number }

interface RewardOf<Id extends string> {
  id: Id
  label: string
  by: Condition
}
const reward = <Id extends string>(id: Id, label: string, by: Condition): RewardOf<Id> => ({
  id,
  label,
  by,
})

/** Tous valables pour une joueuse comme pour un joueur. */
export const TITLES = [
  reward('terreur-du-20', 'Terreur du 20', { badge: 'home-of-20' }),
  reward('machine-a-triples', 'Machine à triples', { badge: 'triples-250' }),
  reward('main-de-chirurgien', 'Main de chirurgien', { badge: 'three-triples' }),
  reward('montre-suisse', 'Montre suisse', { badge: 'swiss-clock' }),
  reward('gants-blancs', 'Gants blancs', { badge: 'clean-50' }),
  reward('pilier', 'Pilier de l’open space', { badge: 'games-200' }),
  reward('bete-noire', 'Bête noire', { badge: 'nemesis' }),
  reward('as-du-cochonnet', 'As du cochonnet', { badge: 'fletanque-3-wins' }),
  reward('fine-lame', 'Fine lame', { badge: 'killer-win' }),
  reward('couteau-suisse', 'Couteau suisse', { badge: 'games-3-wins' }),
  reward('ombre-du-podium', 'Ombre du podium', { badge: 'tournament-final' }),
  reward('maitre-des-cles', 'Maître des clés', { badge: 'cricket-win' }),
  reward('outsider', 'Outsider', { badge: 'outsider' }),
  reward('cote-obscur', 'Côté obscur', { badge: 'secret-66' }),
  reward('agent-double-zero', 'Agent double zéro', { badge: 'secret-7' }),
  reward('grosse-fortune', 'Grosse fortune', { badge: 'points-10000' }),
  reward('artificier', 'Artificier en chef', { badge: 'volleys-100' }),
  reward('zero-dechet', 'Zéro déchet', { badge: 'darts-50' }),
  reward('coeur-d-or', 'Cœur d’or', { badge: 'centre-50' }),
  reward('touche-partout', 'Touche partout', { badge: 'wide-fan' }),
  reward('rouleau-compresseur', 'Rouleau compresseur', { badge: 'win-double' }),
  reward('dragon', 'Dragon de Shanghai', { badge: 'shanghai-3-wins' }),
  reward('force-occulte', 'Force occulte', { badge: 'powers-win' }),
  reward('monument', 'Monument historique', { badge: 'games-300' }),
  reward('danger-public', 'Danger public', { badge: 'wall-100' }),
  reward('erreur-de-livraison', 'Erreur de livraison', { badge: 'neighbours-100' }),
  reward('signal-perdu', 'Signal GPS perdu', { badge: 'no-20' }),
  reward('melon-d-or', 'Melon d’or', { badge: 'overconfident' }),
  reward('figuration', 'Là pour faire le nombre', { badge: 'desert' }),
  reward('poulidor', 'Poulidor du dimanche', { badge: 'second-10' }),
  reward('voiture-balai', 'Voiture-balai', { badge: 'last-10' }),
  reward('sous-pression', 'Craque sous pression', { badge: 'shaky-hand' }),
  reward('coup-de-bol', 'Coup de bol', { badge: 'low-cost' }),
  reward('distributeur', 'Distributeur de points', { badge: 'punching-ball' }),
  reward('zero-ambition', 'Zéro ambition', { badge: 'secret-basic' }),
  reward('erreur-de-casting', 'Erreur de casting', { badge: 'secret-golf' }),
  reward('legende', 'Légende', { percent: 100 }),
]

export const IMPACTS = [
  reward('etincelles', 'Étincelles', { badge: 'three-of-a-kind' }),
  reward('petales', 'Pétales', { badge: 'centre-25' }),
  reward('foudre', 'Foudre', { badge: 'triple-each-volley' }),
  reward('onde', 'Onde de choc', { badge: 'triples-game' }),
  reward('confettis', 'Confettis', { badge: 'wins-10' }),
  reward('pixels', 'Pixels', { badge: 'games-4' }),
  reward('encre', 'Encre', { badge: 'carbon-copy' }),
  reward('lucioles', 'Lucioles', { badge: 'secret-early-bird' }),
]
export type ImpactId = (typeof IMPACTS)[number]['id']

export const BOARDS = [
  reward('laiton', 'Laiton gravé', { shelf: 'precision' }),
  reward('volcan', 'Volcan', { shelf: 'scores' }),
  reward('horlogerie', 'Horlogerie', { shelf: 'regularite' }),
  reward('montagne', 'Haute montagne', { shelf: 'progression' }),
  reward('pub', 'Pub anglais', { shelf: 'assiduite' }),
  reward('arene', 'Arène', { shelf: 'duels' }),
  reward('arcade', 'Arcade néon', { shelf: 'jeux' }),
  reward('finale', 'Grande finale', { shelf: 'tournois' }),
  reward('espace', 'Espace profond', { shelf: 'secrets' }),
  reward('arrakis', 'Arrakis', 'offert'),
  reward('poudlard', 'Grande Salle', 'offert'),
  reward('etoile', 'Étoile de la Mort', 'offert'),
  reward('ring', 'Le ring', 'offert'),
]
export type BoardId = (typeof BOARDS)[number]['id']

export const ENTRANCES = [
  reward('fumee', 'Dans la fumée', { percent: 25 }),
  reward('tapis', 'Sur tapis rouge', { percent: 75 }),
]
export type EntranceId = (typeof ENTRANCES)[number]['id']

export const CROWNS = [
  reward('lasers', 'Aux lasers', { percent: 50 }),
  reward('legendes', 'Des légendes', { percent: 100 }),
]
export type CrownId = (typeof CROWNS)[number]['id']

/** Les pièces de la panoplie, dans l'ordre où on les choisit. */
export const SLOTS = [
  { id: 'title', label: 'Titre', none: 'Sans titre', rewards: TITLES },
  { id: 'board', label: 'Cible', none: 'Cible du plateau', rewards: BOARDS },
  { id: 'impact', label: 'Impact', none: 'Sans effet', rewards: IMPACTS },
  { id: 'entrance', label: 'Entrée', none: 'Entrée classique', rewards: ENTRANCES },
  { id: 'crown', label: 'Sacre', none: 'Sacre classique', rewards: CROWNS },
] as const
export type Slot = (typeof SLOTS)[number]['id']

/** Ce qu'un joueur a choisi de porter ; null laisse le réglage d'origine. */
export interface Gear {
  title: string | null
  board: BoardId | null
  impact: ImpactId | null
  entrance: EntranceId | null
  crown: CrownId | null
}

/** Ce qu'un joueur porte à la cible, le temps de son tour. */
export interface Outfit extends Pick<Gear, 'board' | 'impact'> {
  skin: DartSkin
}

export const BARE: Gear = { title: null, board: null, impact: null, entrance: null, crown: null }

/** Lit la colonne players.gear ; une pièce inconnue est laissée de côté. */
export function readGear(value: unknown): Gear {
  if (typeof value !== 'object' || value === null) return BARE
  const worn = value as Record<string, unknown>
  return Object.fromEntries(
    SLOTS.map(({ id, rewards }) => [
      id,
      rewards.find((option) => option.id === worn[id])?.id ?? null,
    ]),
  ) as unknown as Gear
}

/** La panoplie d'un joueur, vide si la migration v16 n'est pas passée. */
export const gearOf = (player: { gear?: unknown } | null | undefined): Gear =>
  readGear(player?.gear)

/** Le titre qu'il porte, à afficher sous son nom. */
export function titleOf(player: { gear?: unknown } | null | undefined): string | null {
  const { title } = gearOf(player)
  return TITLES.find((option) => option.id === title)?.label ?? null
}

/** Une récompense, avec la pièce de la panoplie qu'elle garnit. */
export interface Reward {
  /** « title:pilier » : unique, toutes pièces confondues. */
  key: string
  slot: string
  label: string
  by: Exclude<Condition, 'offert'>
}

/** Les fléchettes en diamant : le seul modèle rare qu'aucun trophée ne donne seul. */
const DIAMOND: Reward = {
  key: 'dart:diamant',
  slot: 'Fléchettes',
  label: 'Diamant',
  by: { percent: 100 },
}

/** Tout ce qui se gagne ; une pièce offerte n'a pas à être remise. */
export const REWARDS: Reward[] = [
  ...SLOTS.flatMap(({ id, label: slot, rewards }) =>
    rewards.flatMap(({ id: own, label, by }) =>
      by === 'offert' ? [] : { key: `${id}:${own}`, slot, label, by },
    ),
  ),
  DIAMOND,
]

export function isOpen(by: Condition, { badges, shelves, percent }: Collection): boolean {
  if (by === 'offert') return true
  if ('badge' in by) return badges.some((badge) => badge.id === by.badge && badge.earned)
  if ('shelf' in by) return shelves.includes(by.shelf)
  return percent >= by.percent
}

/** Comment la gagner, sans rien dire d'un trophée secret. */
export function howTo(by: Condition, badges: Badge[]): string {
  if (by === 'offert') return OFFERED
  if ('percent' in by) return `${percentLabel(by.percent)} de la collection`
  if ('shelf' in by) {
    return `Étagère ${FAMILIES.find(({ id }) => id === by.shelf)?.label} complète`
  }
  const badge = badges.find(({ id }) => id === by.badge)
  if (!badge) return ''
  return badge.secret && !badge.earned ? 'Trophée secret' : badge.description
}

export const rewardOfShelf = (family: Family) =>
  REWARDS.find(({ by }) => 'shelf' in by && by.shelf === family)

/** Les récompenses déjà remises à un joueur : elles lui restent, quoi qu'il arrive. */
export function givenTo(player: { rewards?: unknown } | null | undefined): string[] {
  const given = player?.rewards
  return Array.isArray(given) ? given.filter((key): key is string => typeof key === 'string') : []
}

export const hasWon = (
  { key, by }: { key: string; by: Condition },
  own: Collection,
  given: string[],
) => given.includes(key) || isOpen(by, own)

/** Les récompenses gagnées qu'on ne lui a pas encore remises. */
export const unclaimed = (own: Collection, given: string[]): Reward[] =>
  REWARDS.filter((reward) => !given.includes(reward.key) && isOpen(reward.by, own))

/** Ce que gagner ce trophée débloque, tel qu'on l'annonce : « le titre Fine lame ». */
export function prizeOf(badgeId: string): string | null {
  const rare = RARES.find(({ badge }) => badge === badgeId)
  if (rare) return `les fléchettes ${rare.label}`
  const won = REWARDS.find(({ by }) => 'badge' in by && by.badge === badgeId)
  if (!won) return null
  return `${won.slot === 'Titre' ? 'le titre' : 'l’impact'} ${won.label}`
}

/** Une plaque du mur des légendes. */
export interface Plaque<P> {
  player: P
  /** 1 pour le premier à avoir tout réuni. */
  rank: number
  date: Date
}

/** Le mur des légendes, de la première à la dernière plaque. */
export const wallOf = <P extends { legend_at?: string | null }>(players: P[]): Plaque<P>[] =>
  players
    .filter((player) => player.legend_at)
    .map((player) => ({ player, date: new Date(player.legend_at!) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((plaque, i) => ({ ...plaque, rank: i + 1 }))

export const rankLabel = (rank: number) => (rank === 1 ? '1er' : `${rank}e`)
