import {
  type Ctx,
  disc,
  fill,
  H,
  halo,
  linear,
  type Roll,
  type RoomArt,
  shape,
  TAU,
  W,
} from './roomBrush'

const SPOTS = [-8.6, -5.2, -2, 2, 5.2, 8.6]
/** Les poteaux du ring : le coin rouge et le coin bleu. */
const POSTS = [
  { x: -5.1, pad: ['#7a0c14', '#e0303a', '#7a0c14'] },
  { x: 5.1, pad: ['#0f2464', '#3a6ae0', '#0f2464'] },
] as const
const ROPES = [
  { y: 0.55, color: '#d42a34' },
  { y: 1.35, color: '#f2efe8' },
  { y: 2.15, color: '#2f5fd6' },
]
/** Le bord du tapis. */
const CANVAS = 3

/** Un rang de spectateurs, de dos à la lumière. */
function stand(ctx: Ctx, roll: Roll, y: number, size: number, shade: number) {
  for (let x = -W; x < W; x += size * (1.5 + roll() * 0.5)) {
    const lift = (roll() - 0.5) * size * 0.7
    const tone = shade + roll() * 14
    ctx.fillStyle = `rgb(${tone + 8}, ${tone + 6}, ${tone + 26})`
    ctx.beginPath()
    ctx.ellipse(x, y + lift + size * 1.5, size * 0.95, size * 1.1, 0, 0, TAU)
    ctx.fill()
    disc(ctx, x, y + lift, size * 0.5)
    ctx.fill()
    // Quelques bras levés.
    if (roll() > 0.78) {
      ctx.strokeStyle = ctx.fillStyle
      ctx.lineWidth = size * 0.26
      ctx.lineCap = 'round'
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(x + side * size * 0.6, y + lift + size)
        ctx.lineTo(x + side * size * 0.95, y + lift - size * 0.9)
        ctx.stroke()
      }
    }
  }
}

/** Une étoile à cinq branches. */
function fiveStar(ctx: Ctx, x: number, y: number, r: number) {
  shape(
    ctx,
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU - Math.PI / 2
      const reach = i % 2 ? r * 0.42 : r
      return [x + Math.cos(a) * reach, y + Math.sin(a) * reach] as const
    }),
  )
  ctx.fill()
}

/** Un calicot étoilé : bleu en haut, rouge et blanc en dessous. */
function banner(ctx: Ctx, x: number, y: number, wide: number, tall: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x - wide / 2, y, wide, tall)
  ctx.clip()
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#ece6da' : '#b81c28'
    ctx.fillRect(x - wide / 2 + (i * wide) / 7, y, wide / 7 + 0.01, tall)
  }
  ctx.fillStyle = '#1c3478'
  ctx.fillRect(x - wide / 2, y, wide, tall * 0.4)
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 3; i++) fiveStar(ctx, x + (i - 1) * wide * 0.3, y + tall * 0.2, wide * 0.12)
  ctx.fillStyle = linear(
    ctx,
    [x - wide / 2, 0],
    [x + wide / 2, 0],
    'rgba(0, 0, 0, 0.4)',
    'rgba(0, 0, 0, 0)',
    'rgba(0, 0, 0, 0.3)',
    'rgba(0, 0, 0, 0)',
    'rgba(0, 0, 0, 0.4)',
  )
  ctx.fillRect(x - wide / 2, y, wide, tall)
  ctx.restore()
}

/** Le faisceau d'un projecteur, vers le ring. */
function beam(ctx: Ctx, x: number, color: string) {
  ctx.fillStyle = linear(ctx, [0, -3.2], [0, 3.4], color, 'rgba(0, 0, 0, 0)')
  shape(ctx, [
    [x - 0.16, -3.1],
    [x + 0.16, -3.1],
    [x * 0.55 + 1.5, 3.4],
    [x * 0.55 - 1.5, 3.4],
  ])
  ctx.fill()
}

/** Un soir de championnat : le ring, ses cordes, et la salle debout. */
export const ROCKY_ROOM: RoomArt = {
  wall: (ctx, roll) => {
    fill(ctx, linear(ctx, [0, -H], [0, H], '#05060f', '#141a38', '#0b0d1e'))
    for (const x of [-6.9, -3.9, 3.9, 6.9]) banner(ctx, x, -2.5, 1.15, 1.9)
    for (let row = 0; row < 7; row++) {
      stand(ctx, roll, -0.5 + row * 0.44, 0.17 + row * 0.03, 50 - row * 6)
    }
    // La poutre des projecteurs.
    ctx.strokeStyle = '#59627a'
    ctx.lineWidth = 0.05
    for (const y of [-3.75, -3.3]) {
      ctx.beginPath()
      ctx.moveTo(-W, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    ctx.beginPath()
    for (let i = 0; i <= 60; i++) ctx.lineTo(-W + i * 0.4, i % 2 ? -3.75 : -3.3)
    ctx.stroke()
    for (const x of SPOTS) {
      ctx.fillStyle = '#1b2032'
      ctx.beginPath()
      ctx.roundRect(x - 0.28, -3.42, 0.56, 0.36, 0.08)
      ctx.fill()
      ctx.fillStyle = '#fff6dc'
      ctx.beginPath()
      ctx.ellipse(x, -3.06, 0.22, 0.07, 0, 0, TAU)
      ctx.fill()
    }
    // Le tapis, son tablier et ses étoiles.
    ctx.fillStyle = linear(ctx, [0, CANVAS], [0, H], '#c9d2e2', '#8a97b4', '#4d5878')
    ctx.fillRect(-W, CANVAS, W * 2, H)
    ctx.fillStyle = '#b81c28'
    ctx.fillRect(-W, CANVAS - 0.07, W * 2, 0.14)
    ctx.fillStyle = 'rgba(28, 52, 120, 0.5)'
    for (const x of [-6.6, -3.3, 3.3, 6.6]) {
      ctx.save()
      ctx.translate(x, 4)
      ctx.scale(1, 0.4)
      fiveStar(ctx, 0, 0, 0.8)
      ctx.restore()
    }
    for (const { y, color } of ROPES) {
      const strand = (shift: number, style: string, width: number) => {
        ctx.strokeStyle = style
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(-W, y - 0.5 + shift)
        ctx.lineTo(POSTS[0].x, y + shift)
        ctx.quadraticCurveTo(0, y + 0.2 + shift, POSTS[1].x, y + shift)
        ctx.lineTo(W, y - 0.5 + shift)
        ctx.stroke()
      }
      strand(0.05, 'rgba(0, 0, 0, 0.45)', 0.17)
      strand(0, color, 0.13)
      strand(-0.03, 'rgba(255, 255, 255, 0.4)', 0.03)
    }
    for (const { x, pad } of POSTS) {
      ctx.fillStyle = linear(ctx, [x - 0.14, 0], [x + 0.14, 0], '#5d6780', '#dfe6f2', '#5d6780')
      ctx.fillRect(x - 0.12, 0, 0.24, CANVAS + 0.2)
      for (const { y } of ROPES) {
        ctx.fillStyle = linear(ctx, [x - 0.3, 0], [x + 0.3, 0], ...pad)
        ctx.beginPath()
        ctx.roundRect(x - 0.27, y - 0.28, 0.54, 0.56, 0.12)
        ctx.fill()
      }
    }
    fill(ctx, 'rgba(8, 8, 26, 0.24)')
  },
  glow: (ctx) => {
    for (const x of SPOTS) {
      beam(ctx, x, 'rgba(210, 225, 255, 0.34)')
      halo(ctx, x, -3.06, 0.95, 'rgba(255, 246, 220, 0.95)', 'rgba(0, 0, 0, 0)')
    }
    halo(
      ctx,
      0,
      0,
      5.2,
      'rgba(255, 214, 150, 0.42)',
      'rgba(120, 140, 255, 0.14)',
      'rgba(0, 0, 0, 0)',
    )
    ctx.fillStyle = linear(ctx, [0, CANVAS], [0, H], 'rgba(200, 215, 255, 0.3)', 'rgba(0, 0, 0, 0)')
    ctx.fillRect(-W, CANVAS, W * 2, H)
  },
}
