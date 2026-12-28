/** La couleur de chacun pendant une partie, dans l'ordre de passage. */
const PLAYER_COLORS = ['#ffd23f', '#e5383b', '#3fa7ff', '#2fd17c', '#ff8a3d', '#b98cff']

/** Hors du rang (un fantôme) : une lumière pâle. */
const UNRANKED = '#cfe0ff'

export function playerColor(rank: number): string {
  if (rank < 0) return UNRANKED
  return PLAYER_COLORS[rank % PLAYER_COLORS.length]
}
