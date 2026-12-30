import { paint } from './units'

/**
 * Une face d'ailette à plat : l'axe de la fléchette à gauche, le bord à droite,
 * l'avant en bas. Un pixel y est carré sur la vraie ailette.
 */
export const WIDTH = 256
export const HEIGHT = 608

type Color = string | CanvasGradient

/** Ce qu'un coup de pinceau laisse : une couleur, et s'il le dit, une matière et un relief. */
export interface Ink {
  color: Color
  /** 0 poli comme un miroir, 1 mat. */
  rough?: number
  /** 0 peinture, 1 métal. */
  metal?: number
  /** 0 creusé, 1 en relief ; le fond est à 0.5. */
  height?: number
}

export interface Easel {
  fill: (path: Path2D, ink: Ink) => void
  line: (path: Path2D, width: number, ink: Ink) => void
  /** Un texte centré, dans la police des titres sauf mention contraire. */
  write: (text: string, x: number, y: number, size: number, ink: Ink, font?: string) => void
  /**
   * Un dessin qui a un haut : son x suit la fléchette, de la pointe vers
   * l'arrière. Il se lit à l'endroit sur les deux faces de l'ailette.
   */
  upright: (x: number, y: number, draw: () => void, tilt?: number) => void
  /** Dessine seulement à l'intérieur de `path`. */
  within: (path: Path2D, draw: () => void) => void
  /** Un dégradé entre deux points. */
  blend: (from: [number, number], to: [number, number], ...colors: string[]) => CanvasGradient
  /** Un halo, du centre vers le bord. */
  glow: (x: number, y: number, radius: number, ...colors: string[]) => CanvasGradient
}

export type Art = (easel: Easel) => void

export interface PaintedLayers {
  color: HTMLCanvasElement
  /** Rugosité dans le vert, métal dans le bleu, comme three les lit. */
  surface: HTMLCanvasElement
  relief: HTMLCanvasElement
}

function gradient(made: CanvasGradient, colors: string[]) {
  colors.forEach((color, i) => {
    made.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), color)
  })
  return made
}

/** Peint un motif sur les deux faces, côte à côte : recto à gauche, verso à droite. */
export function paintFlight(art: Art, displayFont: string): PaintedLayers {
  const blank = () => paint(WIDTH * 2, HEIGHT, () => {})
  const layers: PaintedLayers = { color: blank(), surface: blank(), relief: blank() }
  const color = layers.color.getContext('2d')
  const surface = layers.surface.getContext('2d')
  const relief = layers.relief.getContext('2d')
  if (!color || !surface || !relief) return layers
  const all = [color, surface, relief]
  surface.fillStyle = 'rgb(0, 128, 0)'
  surface.fillRect(0, 0, WIDTH * 2, HEIGHT)
  relief.fillStyle = 'rgb(128, 128, 128)'
  relief.fillRect(0, 0, WIDTH * 2, HEIGHT)

  /** Le même geste sur chaque couche que l'encre renseigne. */
  const apply = (ink: Ink, draw: (ctx: CanvasRenderingContext2D, style: Color) => void) => {
    draw(color, ink.color)
    if (ink.rough !== undefined || ink.metal !== undefined) {
      const rough = Math.round((ink.rough ?? 0.5) * 255)
      draw(surface, `rgb(0, ${rough}, ${Math.round((ink.metal ?? 0) * 255)})`)
    }
    if (ink.height !== undefined) {
      const grey = Math.round(ink.height * 255)
      draw(relief, `rgb(${grey}, ${grey}, ${grey})`)
    }
  }
  const scoped = (enter: (ctx: CanvasRenderingContext2D) => void, draw: () => void) => {
    for (const ctx of all) {
      ctx.save()
      enter(ctx)
    }
    draw()
    for (const ctx of all) ctx.restore()
  }

  for (const back of [false, true]) {
    const easel: Easel = {
      fill: (path, ink) =>
        apply(ink, (ctx, style) => {
          ctx.fillStyle = style
          ctx.fill(path)
        }),
      line: (path, width, ink) =>
        apply(ink, (ctx, style) => {
          ctx.strokeStyle = style
          ctx.lineWidth = width
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.stroke(path)
        }),
      write: (text, x, y, size, ink, font) =>
        apply(ink, (ctx, style) => {
          ctx.font = font ? `${font.replace('$', `${size}px`)}` : `800 ${size}px ${displayFont}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = style
          ctx.fillText(text, x, y)
        }),
      upright: (x, y, draw, tilt = 0) =>
        scoped((ctx) => {
          ctx.transform(0, -1, back ? -1 : 1, 0, x, y)
          ctx.rotate(tilt)
        }, draw),
      within: (path, draw) => scoped((ctx) => ctx.clip(path), draw),
      blend: ([x0, y0], [x1, y1], ...colors) =>
        gradient(color.createLinearGradient(x0, y0, x1, y1), colors),
      glow: (x, y, radius, ...colors) =>
        gradient(color.createRadialGradient(x, y, 0, x, y, radius), colors),
    }
    const face = new Path2D()
    face.rect(0, 0, WIDTH, HEIGHT)
    scoped(
      (ctx) => {
        ctx.translate(back ? WIDTH : 0, 0)
        ctx.clip(face)
      },
      () => art(easel),
    )
  }
  return layers
}

/* ---------- Formes ---------- */

export const rect = (x: number, y: number, width: number, height: number, radius = 0) => {
  const path = new Path2D()
  path.roundRect(x, y, width, height, radius)
  return path
}

/** Toute la face. */
export const wholeFace = () => rect(0, 0, WIDTH, HEIGHT)

export const disc = (x: number, y: number, radius: number) => oval(x, y, radius, radius)

export const oval = (x: number, y: number, rx: number, ry: number, tilt = 0) => {
  const path = new Path2D()
  path.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2)
  return path
}

export const poly = (points: readonly (readonly [number, number])[], closed = true) => {
  const path = new Path2D()
  points.forEach(([x, y], i) => {
    if (i === 0) path.moveTo(x, y)
    else path.lineTo(x, y)
  })
  if (closed) path.closePath()
  return path
}

export const star = (x: number, y: number, radius: number, tips: number, waist = 0.42) =>
  poly(
    Array.from({ length: tips * 2 }, (_, i) => {
      const reach = i % 2 === 0 ? radius : radius * waist
      const angle = (i / tips) * Math.PI - Math.PI / 2
      return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const
    }),
  )

/** Une moitié de silhouette et son reflet, de haut en bas. */
export const mirrored = (half: readonly (readonly [number, number])[]) =>
  poly([...half, ...[...half].reverse().map(([x, y]) => [-x, y] as const)])

/** Une ligne souple qui passe par ces points. */
export function curve(points: readonly (readonly [number, number])[]) {
  const path = new Path2D()
  path.moveTo(...points[0])
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]
    const [nextX, nextY] = points[i + 1]
    const last = i === points.length - 2
    path.quadraticCurveTo(x, y, last ? nextX : (x + nextX) / 2, last ? nextY : (y + nextY) / 2)
  }
  return path
}

/** Des dés toujours pareils : un motif ne change pas d'une fléchette à l'autre. */
export function dice(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}
