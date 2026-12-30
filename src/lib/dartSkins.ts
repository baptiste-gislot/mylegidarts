import { playerColor } from './playerColors'
import { playerKey } from './playerKey'

/** La forme des ailettes. */
export const SHAPES = [
  { id: 'standard', label: 'Standard' },
  { id: 'fine', label: 'Fine' },
  { id: 'poire', label: 'Poire' },
  { id: 'losange', label: 'Losange' },
] as const
export type Shape = (typeof SHAPES)[number]['id']

/** Le métal du fût. */
export const BARRELS = [
  { id: 'tungstene', label: 'Tungstène', color: '#b3b8c2' },
  { id: 'noir', label: 'Noir', color: '#343844' },
  { id: 'laiton', label: 'Laiton', color: '#d9a93c' },
  { id: 'cuivre', label: 'Cuivre', color: '#c8794a' },
] as const
export type Barrel = (typeof BARRELS)[number]['id']

/** Des teintes assez claires pour se lire sur le bleu nuit du plateau. */
export const FLIGHT_COLORS = [
  { value: '#ffd23f', label: 'Jaune' },
  { value: '#ff8a3d', label: 'Orange' },
  { value: '#ff5a5f', label: 'Rouge' },
  { value: '#ff7ac0', label: 'Rose' },
  { value: '#b98cff', label: 'Violet' },
  { value: '#3fa7ff', label: 'Bleu' },
  { value: '#3fe0e0', label: 'Turquoise' },
  { value: '#2fd17c', label: 'Vert' },
  { value: '#c4f04d', label: 'Citron' },
  { value: '#f1f3fa', label: 'Blanc' },
] as const

/**
 * Les modèles rares. Ceux de prestige se gagnent avec un trophée (voir
 * badges.ts), le diamant avec la collection complète ; ceux d'un joueur sont à
 * lui d'office, et à personne d'autre ; ceux d'un univers sont offerts à tous. Leur matière et leurs motifs sont peints
 * dans board3d/rareLooks.ts.
 */
export const RARES = [
  { id: 'or', label: 'Or massif', badge: '180', color: '#ffcf4a' },
  { id: 'flammes', label: 'Flammes', badge: 'big', color: '#ff8a3d' },
  { id: 'damier', label: 'Damier', badge: 'marathon', color: '#f1f3fa' },
  { id: 'carbone', label: 'Carbone', badge: 'cruise', color: '#ff6b61' },
  { id: 'trefle', label: 'Trèfle', badge: 'wins-in-a-row', color: '#4fd98a' },
  { id: 'glacier', label: 'Glacier', badge: 'total-300', color: '#a6e6ff' },
  { id: 'dragon', label: 'Dragon', badge: 'shanghai-win', color: '#54dcae' },
  { id: 'comete', label: 'Comète', badge: 'volley-140', color: '#8fb4ff' },
  { id: 'fauve', label: 'Fauve', badge: 'wins-50', color: '#f2ac45' },
  { id: 'hologramme', label: 'Hologramme', badge: 'all-triples', color: '#e3c8ff' },
  { id: 'couronne', label: 'Couronne', badge: 'untouchable', color: '#d59bff' },
  { id: 'champion', label: 'Champion', badge: 'tournament-win', color: '#ffd76a' },
  { id: 'spectre', label: 'Spectre', badge: 'secret-404', color: '#a9dcff' },
  { id: 'croissant', label: 'Viennoiserie', badge: 'secret-breakfast', color: '#f2b45c' },
  { id: 'galaxie', label: 'Galaxie', badge: 'secret-42', color: '#b98cff' },
  { id: 'miroir', label: 'Miroir', badge: 'secret-mirror', color: '#dfe7f5' },
  // Un modèle par joueur, à lui seul et sans rien à gagner : passions et manies seulement.
  { id: 'manuscrit', label: 'Manuscrit', badge: null, color: '#ecd6a4', owner: 'Adrien L' },
  { id: 'question', label: 'Grande question', badge: null, color: '#48dcd2', owner: 'Aloïs' },
  { id: 'reclamation', label: 'Réclamation', badge: null, color: '#8fb0ff', owner: 'Baptiste' },
  { id: 'trex', label: 'T-Rex', badge: null, color: '#9ad84a', owner: 'Claire' },
  { id: 'colosse', label: 'Colosse', badge: null, color: '#c3c9d4', owner: 'Greg' },
  { id: 'couture', label: 'Haute couture', badge: null, color: '#f3b8a4', owner: 'Léa' },
  { id: 'touchdown', label: 'Touchdown', badge: null, color: '#e59a63', owner: 'Martin' },
  { id: 'vibreur', label: 'Vibreur', badge: null, color: '#ff6f66', owner: 'Mathieu' },
  { id: 'babyfoot', label: 'Baby-foot', badge: null, color: '#5bd88c', owner: 'Olivier' },
  { id: 'usa', label: 'Bannière étoilée', badge: null, color: '#7d9bff', owner: 'Privel' },
  { id: 'aspiration', label: 'Aspiration', badge: null, color: '#ff8079', owner: 'Romain' },
  { id: 'ticket', label: 'Ticket', badge: null, color: '#f4dc9a', owner: 'Thomas' },
  { id: 'tentacules', label: 'Tentacules', badge: null, color: '#c78bff', owner: 'Adrien W' },
  { id: 'costume', label: 'Costume', badge: null, color: '#9db8ff', owner: 'César' },
  { id: 'dossard', label: 'Semi-marathon', badge: null, color: '#ff9a55', owner: 'Mélissa' },
  // Les univers : offerts à tous, sans rien à gagner.
  { id: 'atreides', label: 'Atréides', badge: null, color: '#8fd0ae', saga: 'Dune' },
  { id: 'fremen', label: 'Fremen', badge: null, color: '#ffbd6e', saga: 'Dune' },
  { id: 'muaddib', label: 'Muad’Dib', badge: null, color: '#f5cb62', saga: 'Dune' },
  { id: 'gryffondor', label: 'Gryffondor', badge: null, color: '#ff7560', saga: 'Harry Potter' },
  { id: 'serpentard', label: 'Serpentard', badge: null, color: '#5fd99a', saga: 'Harry Potter' },
  { id: 'serdaigle', label: 'Serdaigle', badge: null, color: '#86a8ff', saga: 'Harry Potter' },
  { id: 'poufsouffle', label: 'Poufsouffle', badge: null, color: '#ffd23f', saga: 'Harry Potter' },
  { id: 'jedi', label: 'Jedi', badge: null, color: '#6fbaff', saga: 'Star Wars' },
  { id: 'sith', label: 'Sith', badge: null, color: '#ff5a55', saga: 'Star Wars' },
  { id: 'mandalorien', label: 'Mandalorien', badge: null, color: '#c8d2de', saga: 'Star Wars' },
  { id: 'droide', label: 'Droïde', badge: null, color: '#8fb4f5', saga: 'Star Wars' },
  { id: 'etalon', label: 'Étalon italien', badge: null, color: '#f0c45a', saga: 'Rocky' },
  { id: 'gants', label: 'Gants rouges', badge: null, color: '#ff6258', saga: 'Rocky' },
  { id: 'tigre', label: 'Œil du tigre', badge: null, color: '#ffa23c', saga: 'Rocky' },
  // Aucun trophée ne la donne seul : il faut toute la collection (voir rewards.ts).
  { id: 'diamant', label: 'Diamant', badge: null, color: '#d8f4ff' },
] as const satisfies {
  id: string
  label: string
  badge: string | null
  /** Sa couleur dans les titres et les lumières. */
  color: string
  /** Le nom, dans la ligue, du seul joueur qui peut le porter. */
  owner?: string
  /** L'univers dont il vient, offert à tous. */
  saga?: string
}[]
export type Rare = (typeof RARES)[number]['id']

/** Un modèle rare, vu sans distinguer ceux de prestige et ceux d'un joueur. */
export interface RareModel {
  id: Rare
  label: string
  /** Null sans `owner` ni `saga` : il faut la collection complète. */
  badge: string | null
  color: string
  /** Le seul joueur qui peut le porter, sans rien avoir à gagner. */
  owner?: string
  /** L'univers dont il vient, offert à tous. */
  saga?: string
}

const MODELS: readonly RareModel[] = RARES

/** Les modèles qui se gagnent, ouverts à tous. */
export const PRESTIGE = MODELS.filter(({ owner, saga }) => !owner && !saga)

/** Les modèles offerts à tous, par univers. */
export const SAGAS = [...new Set(MODELS.flatMap(({ saga }) => saga ?? []))].map((label) => ({
  label,
  models: MODELS.filter(({ saga }) => saga === label),
}))

/** Le modèle réservé à ce joueur, s'il en a un. */
export const ownModel = (name: string): RareModel | undefined =>
  MODELS.find(({ owner }) => owner && playerKey(owner) === playerKey(name))

/** Les fléchettes d'un joueur. Un modèle rare garde la forme choisie et impose le reste. */
export interface DartSkin {
  shape: Shape
  color: string
  barrel: Barrel
  rare: Rare | null
}

const has = <T extends { id: string }>(list: readonly T[], id: unknown): id is T['id'] =>
  list.some((item) => item.id === id)

/** Ce qu'il faut savoir d'un joueur pour connaître ses fléchettes. */
interface Owner {
  name: string
  dart?: unknown
}

/** Vrai pour un modèle connu, tant qu'il n'est pas réservé à un autre joueur. */
const canWear = (rare: unknown, name: string): rare is Rare => {
  const model = MODELS.find(({ id }) => id === rare)
  return !!model && (!model.owner || ownModel(name) === model)
}

/** Les fléchettes enregistrées d'un joueur ; null s'il n'en a pas ou qu'elles sont inconnues. */
export function readSkin(player: Owner | null | undefined): DartSkin | null {
  const value = player?.dart
  if (!player || typeof value !== 'object' || value === null) return null
  const { shape, color, barrel, rare } = value as Record<string, unknown>
  if (!has(SHAPES, shape) || !has(BARRELS, barrel)) return null
  if (typeof color !== 'string' || !FLIGHT_COLORS.some((c) => c.value === color)) return null
  return { shape, color, barrel, rare: canWear(rare, player.name) ? rare : null }
}

/** Les fléchettes de série, dans la couleur du rang de passage. */
export const stockSkin = (rank: number): DartSkin => ({
  shape: 'standard',
  color: playerColor(rank),
  barrel: 'tungstene',
  rare: null,
})

/** Les fléchettes d'un joueur dans une partie : les siennes, ou celles de son rang. */
export function skinOf(player: Owner | null | undefined, rank: number): DartSkin {
  return readSkin(player) ?? stockSkin(rank)
}

/** La couleur qui représente ces fléchettes à l'écran. */
export function skinColor(skin: DartSkin): string {
  return RARES.find((rare) => rare.id === skin.rare)?.color ?? skin.color
}
