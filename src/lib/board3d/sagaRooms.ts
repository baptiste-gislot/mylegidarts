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

/** La crête d'une dune, à cette abscisse. */
const crest = (x: number, y: number, swell: number, phase: number) =>
  y + Math.sin(x * 0.42 + phase) * swell + Math.sin(x * 0.95 + phase * 2.3) * swell * 0.35

/** Une dune : sa crête au soleil, son versant, et les rides du vent. */
function dune(ctx: Ctx, y: number, swell: number, phase: number, tones: [string, string, string]) {
  const [light, slope, shade] = tones
  const outline = (shift: number) => {
    ctx.beginPath()
    for (let x = -W; x <= W; x += 0.2) ctx.lineTo(x, crest(x, y, swell, phase) + shift)
  }
  outline(0)
  ctx.lineTo(W, H)
  ctx.lineTo(-W, H)
  ctx.closePath()
  ctx.fillStyle = linear(ctx, [0, y - swell], [0, y + 2.6], slope, shade)
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgba(60, 22, 6, 0.2)'
  ctx.lineWidth = 0.035
  for (let i = 1; i < 16; i++) {
    outline(i * 0.2 + i * i * 0.012)
    ctx.stroke()
  }
  ctx.restore()
  outline(0)
  ctx.strokeStyle = light
  ctx.lineWidth = 0.06
  ctx.stroke()
}

/** Où se dresse le ver, et le rayon de sa gueule. */
const MAW = { x: -4.9, y: -1.5, r: 1.12 }

/** Shai-Hulud sort du sable, gueule ouverte vers la cible. */
function worm(ctx: Ctx, roll: Roll) {
  const { x, y, r } = MAW
  const at = (t: number) =>
    [x - 1.9 * Math.sin(t * 2.2) - t * 0.4, y + t * 6 - Math.sin(t * Math.PI) * 0.5] as const
  // Du sol vers la tête : chaque anneau recouvre le précédent.
  for (let i = 46; i >= 0; i--) {
    const [px, py] = at(i / 46)
    const ring = r * (1.02 + (i / 46) * 0.3) * (i % 3 === 0 ? 1.05 : 1)
    ctx.fillStyle = linear(ctx, [px - ring, 0], [px + ring, 0], '#4a2410', '#b97a42', '#3a1a0a')
    ctx.beginPath()
    ctx.ellipse(px, py, ring, ring * 0.86, -0.25, 0, TAU)
    ctx.fill()
    if (i % 3 === 0) {
      ctx.strokeStyle = 'rgba(30, 10, 2, 0.6)'
      ctx.lineWidth = 0.05
      ctx.stroke()
    }
  }
  disc(ctx, x, y, r * 1.08)
  ctx.fillStyle = '#8f5a30'
  ctx.fill()
  const throat = ctx.createRadialGradient(x, y, 0, x, y, r)
  throat.addColorStop(0, '#080201')
  throat.addColorStop(0.5, '#2a0c05')
  throat.addColorStop(1, '#7a3416')
  disc(ctx, x, y, r)
  ctx.fillStyle = throat
  ctx.fill()
  // Les rangs de dents, tournés vers le fond.
  for (const [from, to, count, color] of [
    [1, 0.6, 46, '#f2d9a8'],
    [0.76, 0.42, 36, '#d3ac74'],
    [0.54, 0.26, 26, '#9a6c40'],
  ] as const) {
    ctx.fillStyle = color
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU
      const reach = to + roll() * 0.08
      shape(ctx, [
        [x + Math.cos(a - 0.05) * r * from, y + Math.sin(a - 0.05) * r * from],
        [x + Math.cos(a) * r * reach, y + Math.sin(a) * r * reach],
        [x + Math.cos(a + 0.05) * r * from, y + Math.sin(a + 0.05) * r * from],
      ])
      ctx.fill()
    }
  }
}

/** Un ornithoptère au loin, ailes déployées. */
function ornithopter(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.12)
  ctx.scale(size, size)
  ctx.fillStyle = '#2b140a'
  ctx.beginPath()
  ctx.ellipse(0, 0, 0.62, 0.17, 0, 0, TAU)
  ctx.fill()
  ctx.fillRect(0.4, -0.04, 1, 0.08)
  for (const [tipX, tipY] of [
    [-1, -0.85],
    [-0.2, -1.05],
    [0.75, -0.9],
    [-0.8, 0.45],
    [0.6, 0.5],
  ]) {
    shape(ctx, [
      [-0.12, 0],
      [tipX - 0.09, tipY],
      [tipX + 0.09, tipY],
      [0.14, 0],
    ])
    ctx.fill()
  }
  ctx.restore()
}

const WINDOWS = [-10.3, -7.3, -4.3, 4.3, 7.3, 10.3]
/** Les étendards des quatre maisons. */
const BANNERS = [
  { x: -8.8, cloth: ['#5e0c16', '#b51f2c'], trim: '#f0b93a' },
  { x: -5.8, cloth: ['#08371f', '#15804a'], trim: '#ccd6df' },
  { x: 5.8, cloth: ['#0e1f58', '#2a50b4'], trim: '#c98a48' },
  { x: 8.8, cloth: ['#a87408', '#f0b820'], trim: '#241c18' },
] as const

/** Une fenêtre en ogive, de son appui à sa pointe. */
function lancet(ctx: Ctx, x: number, half: number, top: number, bottom: number) {
  const spring = top + half * 1.9
  ctx.beginPath()
  ctx.moveTo(x - half, bottom)
  ctx.lineTo(x - half, spring)
  ctx.quadraticCurveTo(x - half, top + half * 0.7, x, top)
  ctx.quadraticCurveTo(x + half, top + half * 0.7, x + half, spring)
  ctx.lineTo(x + half, bottom)
  ctx.closePath()
}

export const SAGA_ROOMS = {
  /** Arrakis au couchant : les dunes, deux lunes, et le ver qui répond au marteleur. */
  arrakis: {
    wall: (ctx, roll) => {
      fill(ctx, linear(ctx, [0, -H], [0, 2], '#3a1a1c', '#8a3d22', '#d9803a', '#ffd08a'))
      // Le sable en suspension strie le ciel.
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(255, 214, 150, ${0.02 + roll() * 0.06})`
        ctx.fillRect((roll() - 0.6) * 24, -H + roll() * 8, 2 + roll() * 7, 0.03 + roll() * 0.12)
      }
      for (const [x, y, r] of [
        [5.3, -2.35, 0.72],
        [7.1, -3.3, 0.4],
      ]) {
        ctx.fillStyle = linear(ctx, [x - r, y - r], [x + r, y + r], '#fff1d6', '#d99a6a')
        disc(ctx, x, y, r)
        ctx.fill()
        ctx.fillStyle = 'rgba(150, 82, 50, 0.32)'
        for (const [dx, dy, size] of [
          [-0.3, -0.2, 0.22],
          [0.25, 0.3, 0.3],
          [0.35, -0.35, 0.14],
        ]) {
          disc(ctx, x + dx * r, y + dy * r, size * r)
          ctx.fill()
        }
      }
      ornithopter(ctx, 4.5, -0.75, 0.42)
      ornithopter(ctx, 6.4, -1.35, 0.26)
      dune(ctx, 0.9, 0.35, 1.2, ['#ffe0a4', '#d88a48', '#a35427'])
      dune(ctx, 1.7, 0.5, 3.4, ['#ffd08a', '#bd6a30', '#83401c'])
      worm(ctx, roll)
      dune(ctx, 2.7, 0.45, 5.2, ['#f5b468', '#9a4f22', '#5c2811'])
      // Le sable que le ver soulève.
      for (let i = 0; i < 60; i++) {
        halo(
          ctx,
          MAW.x - 1.4 + (roll() - 0.5) * 4.4,
          2.7 - roll() * 1.2,
          0.3 + roll() * 0.7,
          'rgba(240, 180, 110, 0.2)',
          'rgba(240, 180, 110, 0)',
        )
      }
      // Trois Fremen en file, le pas irrégulier.
      ctx.fillStyle = '#1c0b05'
      for (const [x, tall] of [
        [4.4, 0.62],
        [5.05, 0.56],
        [5.9, 0.6],
      ]) {
        const ground = crest(x, 2.7, 0.45, 5.2)
        // Une capuche, une cape que le vent tire, et un bâton.
        ctx.beginPath()
        ctx.moveTo(x + 0.01, ground - tall - 0.1)
        ctx.quadraticCurveTo(x + 0.12, ground - tall, x + 0.09, ground - tall + 0.12)
        ctx.lineTo(x + 0.13, ground - tall * 0.5)
        ctx.lineTo(x + 0.1, ground + 0.05)
        ctx.lineTo(x - 0.08, ground + 0.05)
        ctx.quadraticCurveTo(x - 0.2, ground - tall * 0.3, x - 0.36, ground - tall * 0.24)
        ctx.quadraticCurveTo(x - 0.16, ground - tall * 0.6, x - 0.08, ground - tall + 0.06)
        ctx.quadraticCurveTo(x - 0.08, ground - tall - 0.06, x + 0.01, ground - tall - 0.1)
        ctx.fill()
        ctx.fillRect(x + 0.18, ground - tall * 1.15, 0.022, tall * 1.2)
      }
      dune(ctx, 4, 0.5, 0.6, ['#c9803e', '#6b3215', '#321406'])
      // La cible reste le point le plus clair.
      fill(ctx, 'rgba(48, 16, 8, 0.28)')
    },
    glow: (ctx) => {
      halo(
        ctx,
        0,
        0.4,
        6,
        'rgba(255, 178, 84, 0.6)',
        'rgba(255, 120, 40, 0.24)',
        'rgba(0, 0, 0, 0)',
      )
      halo(ctx, 5.3, -2.35, 1.7, 'rgba(255, 232, 196, 0.6)', 'rgba(0, 0, 0, 0)')
      halo(ctx, 7.1, -3.3, 1, 'rgba(255, 232, 196, 0.5)', 'rgba(0, 0, 0, 0)')
      // Le bleu de l'épice couve au fond de la gueule.
      halo(ctx, MAW.x, MAW.y, 0.8, 'rgba(70, 170, 255, 0.75)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** La Grande Salle un soir de fête : ogives, étendards et plafond étoilé. */
  poudlard: {
    wall: (ctx, roll) => {
      fill(ctx, '#2b2430')
      for (let row = 0; row < 24; row++) {
        for (let column = -1; column < 19; column++) {
          const shade = roll() * 22
          ctx.fillStyle = `rgb(${72 + shade}, ${60 + shade}, ${60 + shade * 0.8})`
          ctx.fillRect(-W + column * 1.35 + (row % 2) * 0.67, -H + row * 0.5, 1.31, 0.46)
        }
      }
      // Le plafond enchanté descend sur les murs, sans bord net.
      ctx.fillStyle = linear(
        ctx,
        [0, -H],
        [0, -0.9],
        '#070a26',
        '#131a4c',
        '#1a2058e0',
        '#1a205800',
      )
      ctx.fillRect(-W, -H, W * 2, H - 0.9)
      for (let i = 0; i < 420; i++) {
        const y = -H + roll() ** 1.5 * 4.4
        ctx.fillStyle = `rgba(255, 246, 220, ${0.25 + roll() * 0.75})`
        disc(ctx, (roll() - 0.5) * 24, y, 0.01 + roll() ** 4 * 0.035)
        ctx.fill()
      }
      for (const x of WINDOWS) {
        lancet(ctx, x, 0.78, -2, 2.3)
        ctx.fillStyle = '#17121a'
        ctx.fill()
        ctx.strokeStyle = '#9a8570'
        ctx.lineWidth = 0.16
        ctx.stroke()
        lancet(ctx, x, 0.64, -1.78, 2.2)
        ctx.save()
        ctx.clip()
        // Le vitrail : des losanges de nuit bleue, avec un éclat chaud çà et là.
        for (let row = 0; row < 16; row++) {
          for (let column = -3; column <= 3; column++) {
            const [cx, cy] = [x + column * 0.3 + (row % 2) * 0.15, -1.8 + row * 0.27]
            const tint = roll()
            ctx.fillStyle =
              tint > 0.9 ? '#e0a040' : tint > 0.8 ? '#8f2f3c' : tint > 0.4 ? '#3a5fae' : '#27427f'
            shape(ctx, [
              [cx, cy - 0.27],
              [cx + 0.15, cy],
              [cx, cy + 0.27],
              [cx - 0.15, cy],
            ])
            ctx.fill()
            ctx.strokeStyle = '#120e16'
            ctx.lineWidth = 0.025
            ctx.stroke()
          }
        }
        ctx.restore()
        ctx.fillStyle = '#9a8570'
        ctx.fillRect(x - 0.045, -1.7, 0.09, 4)
        ctx.fillRect(x - 0.95, 2.3, 1.9, 0.18)
      }
      for (const { x, cloth, trim } of BANNERS) {
        ctx.fillStyle = linear(
          ctx,
          [x - 0.55, 0],
          [x + 0.55, 0],
          cloth[0],
          cloth[1],
          cloth[0],
          cloth[1],
        )
        shape(ctx, [
          [x - 0.52, -1.7],
          [x + 0.52, -1.7],
          [x + 0.52, 1.35],
          [x, 0.85],
          [x - 0.52, 1.35],
        ])
        ctx.fill()
        ctx.strokeStyle = trim
        ctx.lineWidth = 0.07
        ctx.stroke()
        // Un écu uni : la couleur suffit à dire la maison.
        ctx.fillStyle = trim
        ctx.beginPath()
        ctx.moveTo(x - 0.26, -0.75)
        ctx.lineTo(x + 0.26, -0.75)
        ctx.lineTo(x + 0.26, -0.35)
        ctx.quadraticCurveTo(x + 0.22, 0, x, 0.14)
        ctx.quadraticCurveTo(x - 0.22, 0, x - 0.26, -0.35)
        ctx.fill()
        ctx.fillRect(x - 0.68, -1.78, 1.36, 0.1)
      }
      // Le lambris, puis les longues tables qui filent vers le fond.
      ctx.fillStyle = linear(ctx, [0, 2.6], [0, H], '#4a2d1c', '#160b07')
      ctx.fillRect(-W, 2.6, W * 2, H)
      ctx.fillStyle = '#8a5a34'
      ctx.fillRect(-W, 2.6, W * 2, 0.09)
      for (const x of [-7.4, -3, 3, 7.4]) {
        ctx.fillStyle = linear(ctx, [0, 2.9], [0, H], '#9a6436', '#4e2d16')
        shape(ctx, [
          [x * 0.72 - 0.4, 2.9],
          [x * 0.72 + 0.4, 2.9],
          [x * 1.25 + 1.2, H],
          [x * 1.25 - 1.2, H],
        ])
        ctx.fill()
        for (let i = 0; i < 26; i++) {
          const t = roll()
          const along = x * (0.72 + 0.53 * t) + (roll() - 0.5) * (0.6 + 1.3 * t)
          ctx.fillStyle = ['#ffdf8a', '#e8b04a', '#d8dde6'][Math.floor(roll() * 3)]
          disc(ctx, along, 2.95 + t * 3, 0.025 + t * 0.05)
          ctx.fill()
        }
      }
      fill(ctx, 'rgba(14, 8, 22, 0.3)')
    },
    glow: (ctx) => {
      halo(
        ctx,
        0,
        0,
        5.6,
        'rgba(255, 190, 100, 0.42)',
        'rgba(255, 150, 60, 0.16)',
        'rgba(0, 0, 0, 0)',
      )
      for (const x of WINDOWS) halo(ctx, x, 0.2, 1.9, 'rgba(90, 140, 255, 0.4)', 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = linear(
        ctx,
        [0, 2.4],
        [0, H],
        'rgba(255, 170, 80, 0)',
        'rgba(255, 170, 80, 0.3)',
      )
      ctx.fillRect(-W, 2.4, W * 2, H)
    },
  },
} satisfies Record<string, RoomArt>
