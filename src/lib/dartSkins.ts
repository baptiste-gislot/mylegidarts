import { playerColor } from './playerColors'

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
 * Les modèles rares : chacun se gagne avec un trophée (voir badges.ts), sauf le
 * dernier, réservé à la collection complète. Leur
 * matière et leurs motifs sont peints dans board3d/rareLooks.ts.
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
  // Un clin d'œil par joueur, tiré des personnalités de powers.ts : passions et manies seulement.
  { id: 'manuscrit', label: 'Manuscrit', badge: 'crescendo', color: '#ecd6a4', wink: 'Adrien L' },
  { id: 'question', label: 'Grande question', badge: 'big-table', color: '#48dcd2', wink: 'Aloïs' },
  { id: 'reclamation', label: 'Réclamation', badge: 'revenge', color: '#8fb0ff', wink: 'Baptiste' },
  { id: 'trex', label: 'T-Rex', badge: 'bull-5', color: '#9ad84a', wink: 'Claire' },
  { id: 'colosse', label: 'Colosse', badge: 'landslide', color: '#c3c9d4', wink: 'Greg' },
  { id: 'couture', label: 'Haute couture', badge: 'good-loser', color: '#f3b8a4', wink: 'Léa' },
  { id: 'vibreur', label: 'Vibreur', badge: 'photo-finish', color: '#ff6f66', wink: 'Mathieu' },
  { id: 'babyfoot', label: 'Baby-foot', badge: 'wire-to-wire', color: '#5bd88c', wink: 'Olivier' },
  { id: 'touchdown', label: 'Touchdown', badge: 'comeback', color: '#e59a63', wink: 'Privel' },
  { id: 'aspiration', label: 'Aspiration', badge: 'hold-up', color: '#ff8079', wink: 'Romain' },
  { id: 'ticket', label: 'Ticket', badge: 'tournament-in', color: '#f4dc9a', wink: 'Thomas' },
  {
    id: 'tentacules',
    label: 'Tentacules',
    badge: 'secret-tentacles',
    color: '#c78bff',
    wink: 'Adrien W',
  },
  {
    id: 'costume',
    label: 'Costume',
    badge: 'secret-under-control',
    color: '#9db8ff',
    wink: 'César',
  },
  { id: 'injuste', label: 'Pas juste !', badge: 'secret-unfair', color: '#ff6a55', wink: 'Martin' },
  {
    id: 'dossard',
    label: 'Semi-marathon',
    badge: 'secret-km-21',
    color: '#ff9a55',
    wink: 'Mélissa',
  },
  // Aucun trophée ne la donne seul : il faut toute la collection (voir rewards.ts).
  { id: 'diamant', label: 'Diamant', badge: null, color: '#d8f4ff' },
] as const satisfies {
  id: string
  label: string
  badge: string | null
  /** Sa couleur dans les titres et les lumières. */
  color: string
  /** Le joueur dont il s'inspire ; n'importe qui peut le gagner. */
  wink?: string
}[]
export type Rare = (typeof RARES)[number]['id']

/** Un modèle rare, vu sans distinguer ceux d'un joueur. */
export interface RareModel {
  id: Rare
  label: string
  /** Null : il faut la collection complète. */
  badge: string | null
  color: string
  wink?: string
}

/** Les fléchettes d'un joueur. Un modèle rare garde la forme choisie et impose le reste. */
export interface DartSkin {
  shape: Shape
  color: string
  barrel: Barrel
  rare: Rare | null
}

const has = <T extends { id: string }>(list: readonly T[], id: unknown): id is T['id'] =>
  list.some((item) => item.id === id)

/** Lit la colonne players.dart ; null si elle est vide ou ne dit rien de connu. */
export function readSkin(value: unknown): DartSkin | null {
  if (typeof value !== 'object' || value === null) return null
  const { shape, color, barrel, rare } = value as Record<string, unknown>
  if (!has(SHAPES, shape) || !has(BARRELS, barrel)) return null
  if (typeof color !== 'string' || !FLIGHT_COLORS.some((c) => c.value === color)) return null
  return { shape, color, barrel, rare: has(RARES, rare) ? rare : null }
}

/** Les fléchettes de série, dans la couleur du rang de passage. */
export const stockSkin = (rank: number): DartSkin => ({
  shape: 'standard',
  color: playerColor(rank),
  barrel: 'tungstene',
  rare: null,
})

/** Les fléchettes d'un joueur dans une partie : les siennes, ou celles de son rang. */
export function skinOf(player: { dart?: unknown } | null | undefined, rank: number): DartSkin {
  return readSkin(player?.dart) ?? stockSkin(rank)
}

/** La couleur qui représente ces fléchettes à l'écran. */
export function skinColor(skin: DartSkin): string {
  return RARES.find((rare) => rare.id === skin.rare)?.color ?? skin.color
}
