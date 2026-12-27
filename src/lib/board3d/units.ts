/** Une unité de la scène vaut 100 mm : les rayons de BOARD_MM se convertissent ici. */
export const MM = 0.01

/** Un canevas 2D hors écran, pour peindre une texture. */
export function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  return canvas
}
