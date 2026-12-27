/** La couleur de chacun pendant une partie, dans l'ordre de passage. */
const PLAYER_COLORS = ['#ffd23f', '#e5383b', '#3fa7ff', '#2fd17c', '#ff8a3d', '#b98cff']

export function playerColor(rank: number): string {
  return PLAYER_COLORS[rank % PLAYER_COLORS.length]
}
