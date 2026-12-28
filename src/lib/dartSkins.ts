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

/** Les modèles rares : chacun se gagne avec un trophée (voir badges.ts). */
export const RARES = [
  { id: 'or', label: 'Or massif', badge: '180', color: '#ffcf4a', barrel: 'laiton' },
  { id: 'flammes', label: 'Flammes', badge: 'big', color: '#ff8a3d', barrel: 'noir' },
  { id: 'damier', label: 'Damier', badge: 'marathon', color: '#f1f3fa', barrel: 'noir' },
  { id: 'spectre', label: 'Spectre', badge: 'secret-404', color: '#a9dcff', barrel: 'tungstene' },
  {
    id: 'croissant',
    label: 'Viennoiserie',
    badge: 'secret-breakfast',
    color: '#f2b45c',
    barrel: 'cuivre',
  },
  { id: 'galaxie', label: 'Galaxie', badge: 'secret-42', color: '#b98cff', barrel: 'noir' },
] as const satisfies {
  id: string
  label: string
  badge: string
  /** Sa couleur dans les titres et les lumières. */
  color: string
  barrel: Barrel
}[]
export type Rare = (typeof RARES)[number]['id']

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
