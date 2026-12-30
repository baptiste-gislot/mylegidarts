// Les pinceaux communs à toutes les salles.

export type Ctx = CanvasRenderingContext2D
export type Roll = () => number
export const TAU = Math.PI * 2

/** Le fond d'une salle couvre 24 × 12 unités de scène ; la cible est au centre, y vers le bas. */
export const ROOM = { width: 24, height: 12 } as const
export const [W, H] = [ROOM.width / 2, ROOM.height / 2]

export const linear = (
  ctx: Ctx,
  from: [number, number],
  to: [number, number],
  ...colors: string[]
) => {
  const made = ctx.createLinearGradient(...from, ...to)
  colors.forEach((color, i) => {
    made.addColorStop(i / (colors.length - 1), color)
  })
  return made
}
export const halo = (ctx: Ctx, x: number, y: number, r: number, ...colors: string[]) => {
  const made = ctx.createRadialGradient(x, y, 0, x, y, r)
  colors.forEach((color, i) => {
    made.addColorStop(i / (colors.length - 1), color)
  })
  ctx.fillStyle = made
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
export const fill = (ctx: Ctx, style: string | CanvasGradient) => {
  ctx.fillStyle = style
  ctx.fillRect(-W, -H, W * 2, H * 2)
}
export const disc = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}
export const shape = (ctx: Ctx, points: readonly (readonly [number, number])[]) => {
  ctx.beginPath()
  points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
}

export interface RoomArt {
  /** Le fond, opaque. */
  wall: (ctx: Ctx, roll: Roll) => void
  /** Ce qui éclaire : lave, torches, néons. Respire, et s'embrase à chaque impact. */
  glow: (ctx: Ctx, roll: Roll) => void
}
