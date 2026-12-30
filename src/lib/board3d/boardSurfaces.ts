import * as THREE from 'three'
import { BOARD_MM } from '@/lib/realBoard'
import type { FaceLook, Frieze, Grain } from './boardLooks'
import { dice } from './easel'
import { paint } from './units'

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2

const grey = (shade: number, alpha: number) => `rgba(${shade}, ${shade}, ${shade}, ${alpha})`

/** Chaque matière en niveaux de gris : elle assombrit la couleur et creuse le relief. */
const GRAINS: Record<Grain, (ctx: Ctx, size: number) => void> = {
  /** Le bout des fibres, vu de face : un semis de points serrés. */
  sisal: (ctx, size) => {
    ctx.fillStyle = '#d6d6d6'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = grey(150 + Math.random() * 105, 0.55)
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2.2, 1.4)
    }
  },
  /** Un métal brossé : de longues rayures fines. */
  brosse: (ctx, size) => {
    ctx.fillStyle = '#e2e2e2'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = grey(165 + Math.random() * 90, 0.3)
      ctx.fillRect(Math.random() * size - 60, Math.random() * size, 60 + Math.random() * 220, 1)
    }
  },
  /** Une pierre grenue, piquée de creux. */
  roche: (ctx, size) => {
    ctx.fillStyle = '#d2d2d2'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 2600; i++) {
      const [x, y, r] = [Math.random() * size, Math.random() * size, 2 + Math.random() * 15]
      const spot = ctx.createRadialGradient(x, y, 0, x, y, r)
      const shade = 140 + Math.random() * 115
      spot.addColorStop(0, grey(shade, 0.34))
      spot.addColorStop(1, grey(shade, 0))
      ctx.fillStyle = spot
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = grey(90 + Math.random() * 165, 0.4)
      ctx.fillRect(Math.random() * size, Math.random() * size, 1.4, 1.4)
    }
  },
  /** Une gravure au tour : des vagues parallèles qui se croisent. */
  guilloche: (ctx, size) => {
    ctx.fillStyle = '#dedede'
    ctx.fillRect(0, 0, size, size)
    ctx.lineWidth = 2
    const waves = 32
    for (const [phase, shade] of [
      [0, 158],
      [Math.PI, 250],
    ]) {
      ctx.strokeStyle = grey(shade, 0.7)
      for (let i = -1; i <= waves; i++) {
        ctx.beginPath()
        for (let x = 0; x <= size; x += 4) {
          const y = (i * size) / waves + Math.sin((x / size) * TAU * 8 + phase) * 7
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }
  },
}

const grains = new Map<Grain, HTMLCanvasElement>()

/** La matière, en carreau. Son dessin sert à toutes les scènes ; la texture, à une seule. */
export function grainTexture(grain: Grain): THREE.Texture {
  const size = 512
  let canvas = grains.get(grain)
  if (!canvas) {
    canvas = paint(size, size, (ctx) => GRAINS[grain](ctx, size))
    grains.set(grain, canvas)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Les bords de la couronne, en millimètres ; les numéros occupent le milieu. */
const INNER = BOARD_MM.doubleOut + 3
const OUTER = BOARD_MM.edge - 2

/** Répète un dessin autour de la couronne, son haut tourné vers l'extérieur. */
function around(ctx: Ctx, count: number, radius: number, draw: (i: number) => void, shift = 0) {
  for (let i = 0; i < count; i++) {
    ctx.save()
    ctx.rotate(((i + shift) / count) * TAU)
    ctx.translate(0, -radius)
    draw(i)
    ctx.restore()
  }
}

function circle(ctx: Ctx, radius: number, width: number) {
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, TAU)
  ctx.stroke()
}

/** Entre deux numéros, là où passe un fil. */
const BETWEEN = 0.5

const FRIEZES: Record<Frieze, (ctx: Ctx) => void> = {
  filigrane: (ctx) => {
    circle(ctx, INNER, 1)
    circle(ctx, OUTER, 1.6)
    ctx.lineWidth = 0.9
    // Des volutes en miroir de part et d'autre de chaque fil.
    around(
      ctx,
      20,
      198,
      () => {
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.moveTo(0, 22)
          ctx.bezierCurveTo(side * 10, 10, side * 9, -6, 0, -8)
          ctx.bezierCurveTo(side * -5, -9, side * -4, -17, side * 3, -16)
          ctx.stroke()
        }
        ctx.beginPath()
        ctx.arc(0, -21, 1.8, 0, TAU)
        ctx.fill()
      },
      BETWEEN,
    )
  },
  fissures: (ctx) => {
    const roll = dice(17)
    ctx.shadowColor = ctx.strokeStyle as string
    ctx.shadowBlur = 16
    circle(ctx, OUTER, 1.6)
    around(
      ctx,
      20,
      0,
      () => {
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo((roll() - 0.5) * 4, -OUTER)
        for (let r = OUTER; r > INNER; r -= 7) ctx.lineTo((roll() - 0.5) * 9, -r)
        ctx.stroke()
      },
      BETWEEN,
    )
  },
  minutes: (ctx) => {
    circle(ctx, OUTER, 0.9)
    circle(ctx, INNER, 0.9)
    around(ctx, 100, OUTER, (i) => {
      const long = i % 5 === 0
      ctx.fillRect(long ? -0.9 : -0.4, 1, long ? 1.8 : 0.8, long ? 7 : 4)
    })
  },
  cristaux: (ctx) => {
    const roll = dice(5)
    circle(ctx, OUTER, 1)
    around(
      ctx,
      60,
      INNER - 2,
      (i) => {
        const height = 5 + roll() * 7 + (i % 3 === 1 ? 7 : 0)
        ctx.globalAlpha = 0.45 + roll() * 0.55
        ctx.beginPath()
        ctx.moveTo(-3.4, 0)
        ctx.lineTo((roll() - 0.5) * 3, -height)
        ctx.lineTo(3.4, 0)
        ctx.fill()
      },
      BETWEEN,
    )
  },
  rivets: (ctx) => {
    circle(ctx, INNER, 2)
    circle(ctx, OUTER, 3)
    around(
      ctx,
      20,
      OUTER - 9,
      () => {
        ctx.beginPath()
        ctx.arc(0, 0, 3.4, 0, TAU)
        ctx.fill()
      },
      BETWEEN,
    )
  },
  grecque: (ctx) => {
    circle(ctx, INNER, 1.2)
    circle(ctx, OUTER, 1.2)
    circle(ctx, OUTER - 10, 1)
    ctx.lineWidth = 1.5
    around(ctx, 60, OUTER - 5, () => {
      ctx.beginPath()
      ctx.moveTo(-9, 3)
      ctx.lineTo(-9, -3)
      ctx.lineTo(4, -3)
      ctx.lineTo(4, 1)
      ctx.lineTo(-3, 1)
      ctx.stroke()
    })
  },
  neon: (ctx) => {
    ctx.shadowColor = ctx.strokeStyle as string
    ctx.shadowBlur = 22
    circle(ctx, INNER, 1.4)
    circle(ctx, OUTER - 1, 2)
    around(ctx, 20, 199, () => ctx.fillRect(-0.8, -9, 1.6, 18), BETWEEN)
  },
  lauriers: (ctx) => {
    circle(ctx, INNER, 1.4)
    around(ctx, 80, OUTER - 4, (i) => {
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.ellipse(1, side * 3, 5.6, 1.9, side * 0.5, 0, TAU)
        ctx.globalAlpha = i % 2 ? 1 : 0.7
        ctx.fill()
      }
    })
  },
  etoiles: (ctx) => {
    const roll = dice(29)
    circle(ctx, OUTER, 0.8)
    for (let i = 0; i < 260; i++) {
      const [a, r] = [roll() * TAU, INNER + roll() * (OUTER - INNER)]
      ctx.globalAlpha = 0.25 + roll() * 0.6
      ctx.beginPath()
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 0.3 + roll() * 0.7, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 0.9
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.ellipse(0, 0, OUTER - 1, INNER + 8, 0.4, 0, TAU)
    ctx.stroke()
  },
  dunes: (ctx) => {
    circle(ctx, INNER, 1.2)
    circle(ctx, OUTER, 1.6)
    // Des crêtes qui se chevauchent, comme vues du ciel.
    for (let ring = 0; ring < 6; ring++) {
      ctx.globalAlpha = 0.9 - ring * 0.1
      ctx.lineWidth = 1.3
      ctx.beginPath()
      for (let i = 0; i <= 720; i++) {
        const a = (i / 720) * TAU
        const r = OUTER - 5 - ring * 7.5 + Math.sin(a * 20 + ring * 1.1) * 3.4
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.stroke()
    }
  },
  ogives: (ctx) => {
    circle(ctx, INNER, 1.2)
    circle(ctx, OUTER, 1.8)
    ctx.lineWidth = 1.2
    around(ctx, 60, INNER, () => {
      for (const [half, top] of [
        [8, 34],
        [4.6, 26],
      ]) {
        ctx.beginPath()
        ctx.moveTo(-half, 0)
        ctx.lineTo(-half, -top * 0.5)
        ctx.quadraticCurveTo(-half, -top * 0.82, 0, -top)
        ctx.quadraticCurveTo(half, -top * 0.82, half, -top * 0.5)
        ctx.lineTo(half, 0)
        ctx.stroke()
      }
    })
  },
  panneaux: (ctx) => {
    const roll = dice(83)
    circle(ctx, INNER, 1.4)
    circle(ctx, OUTER, 1.8)
    // Une coque de blindage, plaque après plaque.
    const depth = (OUTER - INNER - 4) / 5
    for (let ring = 0; ring < 5; ring++) {
      const r = INNER + 2 + (ring + 0.5) * depth
      for (let a = 0; a < TAU; ) {
        const span = 0.03 + roll() ** 2 * 0.5
        ctx.globalAlpha = 0.12 + roll() * 0.24
        ctx.lineWidth = depth - 1.2
        ctx.lineCap = 'butt'
        ctx.beginPath()
        ctx.arc(0, 0, r, a, Math.min(TAU, a + span - 0.008))
        ctx.stroke()
        a += span
      }
    }
  },
  cordes: (ctx) => {
    // Trois cordes torsadées, et une étoile entre les numéros.
    for (const r of [INNER + 2, OUTER - 7, OUTER - 1]) {
      circle(ctx, r, 2.2)
    }
    ctx.lineWidth = 0.7
    ctx.globalAlpha = 0.7
    around(ctx, 180, OUTER - 4, () => {
      ctx.beginPath()
      ctx.moveTo(-2, 2)
      ctx.lineTo(2, -2)
      ctx.stroke()
    })
    ctx.globalAlpha = 1
    around(
      ctx,
      20,
      196,
      () => {
        ctx.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU - Math.PI / 2
          const r = i % 2 ? 2.5 : 6
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        ctx.fill()
      },
      BETWEEN,
    )
  },
}

/** La frise d'une couronne, sur fond transparent, posée sous les numéros. */
export function friezeTexture({ kind, color }: NonNullable<FaceLook['frieze']>): THREE.Texture {
  const size = 1024
  const texture = new THREE.CanvasTexture(
    paint(size, size, (ctx) => {
      ctx.translate(size / 2, size / 2)
      ctx.scale(size / (BOARD_MM.edge * 2), size / (BOARD_MM.edge * 2))
      ctx.strokeStyle = color
      ctx.fillStyle = color
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      FRIEZES[kind](ctx)
      // Les numéros se lisent d'abord : la frise s'efface derrière eux.
      ctx.shadowBlur = 0
      ctx.globalAlpha = 0.8
      ctx.globalCompositeOperation = 'destination-out'
      around(ctx, 20, 196, () => {
        const veil = ctx.createRadialGradient(0, 0, 6, 0, 0, 24)
        veil.addColorStop(0, 'rgba(0, 0, 0, 1)')
        veil.addColorStop(0.7, 'rgba(0, 0, 0, 0.9)')
        veil.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = veil
        ctx.fillRect(-24, -20, 48, 40)
      })
    }),
  )
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
