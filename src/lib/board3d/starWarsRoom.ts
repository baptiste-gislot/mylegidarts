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

/** La station, à demi dans l'ombre. */
const STATION = { x: 4.85, y: -1.35, r: 1.75 }

function station(ctx: Ctx, roll: Roll) {
  const { x, y, r } = STATION
  ctx.save()
  disc(ctx, x, y, r)
  ctx.clip()
  ctx.fillStyle = '#8b95a4'
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  // Des rangées de panneaux, plus serrées vers les pôles.
  for (let row = -13; row < 13; row++) {
    const top = y + Math.sin((row / 13) * (Math.PI / 2)) * r
    const tall = Math.sin(((row + 1) / 13) * (Math.PI / 2)) * r - (top - y)
    for (let at = x - r; at < x + r; ) {
      const wide = 0.05 + roll() ** 2 * 0.62
      const shade = 128 + roll() * 26
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 18})`
      ctx.fillRect(at, top, wide - 0.008, tall - 0.012)
      at += wide
    }
  }
  ctx.fillStyle = '#2b313c'
  ctx.fillRect(x - r, y - 0.045, r * 2, 0.09)
  // La grande parabole, creusée dans l'hémisphère nord.
  const [dx, dy, dr] = [x - 0.62, y - 0.78, 0.5]
  ctx.fillStyle = linear(ctx, [dx - dr, dy - dr], [dx + dr, dy + dr], '#3e4654', '#b4bdca')
  disc(ctx, dx, dy, dr)
  ctx.fill()
  ctx.strokeStyle = '#39404d'
  ctx.lineWidth = 0.03
  for (const size of [1, 0.66, 0.34]) {
    disc(ctx, dx, dy, dr * size)
    ctx.stroke()
  }
  const night = ctx.createRadialGradient(x - r * 0.7, y - r * 0.5, r * 0.4, x, y, r * 1.6)
  night.addColorStop(0, 'rgba(4, 6, 14, 0)')
  night.addColorStop(0.55, 'rgba(4, 6, 14, 0.62)')
  night.addColorStop(1, 'rgba(4, 6, 14, 0.97)')
  ctx.fillStyle = night
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  for (let i = 0; i < 90; i++) {
    const [px, py] = [x + (roll() * 1.7 - 0.7) * r, y + (roll() - 0.5) * 2 * r]
    ctx.fillStyle = `rgba(255, 232, 170, ${0.35 + roll() * 0.6})`
    ctx.fillRect(px, py, 0.022, 0.016)
  }
  ctx.restore()
}

/** Un croiseur en fer de lance, vu de trois quarts. */
function cruiser(ctx: Ctx, roll: Roll, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.13)
  ctx.scale(size, size)
  ctx.fillStyle = linear(ctx, [0, -0.5], [0, 0.4], '#c5cdd8', '#7c8695')
  shape(ctx, [
    [2.1, 0.12],
    [-1.6, -0.52],
    [-1.75, 0.08],
  ])
  ctx.fill()
  ctx.fillStyle = linear(ctx, [0, 0], [0, 0.55], '#565f6d', '#242a34')
  shape(ctx, [
    [2.1, 0.12],
    [-1.75, 0.08],
    [-1.6, 0.52],
  ])
  ctx.fill()
  // La superstructure en gradins et sa passerelle.
  for (const [x0, x1, top, base, color] of [
    [-1.6, 0.1, -0.56, -0.24, '#98a2b0'],
    [-1.55, -0.55, -0.76, -0.5, '#b0b9c5'],
    [-1.4, -1.02, -1.02, -0.74, '#8b95a3'],
    [-1.56, -0.86, -1.14, -1.0, '#c2cad5'],
  ] as const) {
    ctx.fillStyle = color
    shape(ctx, [
      [x0, base],
      [x0 + 0.05, top],
      [x1 - 0.12, top],
      [x1, base],
    ])
    ctx.fill()
  }
  for (let i = 0; i < 130; i++) {
    const along = roll()
    const spread = 1 - along
    ctx.fillStyle = `rgba(255, 238, 190, ${0.3 + roll() * 0.6})`
    ctx.fillRect(-1.6 + along * 3.4, 0.1 + (roll() - 0.45) * 0.72 * spread, 0.022, 0.014)
  }
  ctx.restore()
}

/** Un chasseur rebelle : quatre ailes en croix. */
function rebel(ctx: Ctx, x: number, y: number, size: number, tilt: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(size, size)
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.fillStyle = '#bcc4cf'
    shape(ctx, [
      [sx * 0.12, sy * 0.02],
      [sx * 0.12, sy * 0.14],
      [sx * 1, sy * 0.56],
      [sx * 1, sy * 0.46],
    ])
    ctx.fill()
    ctx.fillStyle = '#c8352c'
    shape(ctx, [
      [sx * 0.6, sy * 0.26],
      [sx * 0.6, sy * 0.37],
      [sx * 0.76, sy * 0.45],
      [sx * 0.76, sy * 0.35],
    ])
    ctx.fill()
    ctx.fillStyle = '#6b7482'
    disc(ctx, sx * 0.3, sy * 0.17, 0.12)
    ctx.fill()
    ctx.fillStyle = '#ffb08a'
    disc(ctx, sx * 0.3, sy * 0.17, 0.07)
    ctx.fill()
  }
  ctx.fillStyle = '#e4e8ee'
  disc(ctx, 0, 0, 0.17)
  ctx.fill()
  ctx.fillStyle = '#29313f'
  disc(ctx, 0, -0.04, 0.08)
  ctx.fill()
  ctx.restore()
}

/** Un chasseur impérial : une bille entre deux panneaux. */
function imperial(ctx: Ctx, x: number, y: number, size: number, tilt: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(size, size)
  ctx.fillStyle = '#8a94a3'
  ctx.fillRect(-0.7, -0.06, 1.4, 0.12)
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1c222d'
    ctx.strokeStyle = '#a9b3c1'
    ctx.lineWidth = 0.05
    shape(ctx, [
      [side * 0.62, -0.72],
      [side * 0.84, -0.5],
      [side * 0.84, 0.5],
      [side * 0.62, 0.72],
      [side * 0.7, 0],
    ])
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillStyle = '#a4aebc'
  disc(ctx, 0, 0, 0.27)
  ctx.fill()
  ctx.fillStyle = '#141a24'
  disc(ctx, 0, 0, 0.15)
  ctx.fill()
  ctx.restore()
}

/** L'orbite d'une lune forestière, en pleine bataille. */
export const STAR_WARS_ROOM: RoomArt = {
  wall: (ctx, roll) => {
    fill(ctx, linear(ctx, [-W, -H], [W, H], '#04060f', '#0a1024', '#060814'))
    for (let i = 0; i < 40; i++) {
      halo(
        ctx,
        (roll() - 0.5) * 24,
        (roll() - 0.5) * 9,
        1.5 + roll() * 2.5,
        i % 2 ? 'rgba(40, 70, 150, 0.12)' : 'rgba(80, 50, 130, 0.1)',
        'rgba(0, 0, 0, 0)',
      )
    }
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = `rgba(${215 + roll() * 40}, ${225 + roll() * 30}, 255, ${0.2 + roll() ** 3 * 0.8})`
      disc(ctx, (roll() - 0.5) * 24, (roll() - 0.5) * 12, 0.009 + roll() ** 6 * 0.035)
      ctx.fill()
    }
    // La lune forestière monte par le bas.
    const [mx, my, mr] = [-3.6, 9.4, 7.1]
    ctx.save()
    disc(ctx, mx, my, mr)
    ctx.clip()
    ctx.fillStyle = linear(ctx, [0, my - mr], [0, H], '#5fa07a', '#1f4a3a', '#0a1c1c')
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2)
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = roll() > 0.45 ? 'rgba(220, 240, 235, 0.13)' : 'rgba(10, 50, 36, 0.24)'
      ctx.beginPath()
      ctx.ellipse(
        mx + (roll() - 0.5) * 13,
        my - mr + roll() * 4,
        0.3 + roll() * 1.3,
        0.05 + roll() * 0.15,
        (roll() - 0.5) * 0.5,
        0,
        TAU,
      )
      ctx.fill()
    }
    ctx.restore()
    station(ctx, roll)
    cruiser(ctx, roll, -5, 0.75, 0.8)
    cruiser(ctx, roll, -8.6, -0.7, 0.42)
    rebel(ctx, -4.4, -1.75, 0.62, -0.35)
    rebel(ctx, -5.6, -2.55, 0.36, -0.3)
    imperial(ctx, 4.4, 1.75, 0.52, 0.28)
    imperial(ctx, 5.6, 1.1, 0.34, 0.2)
    imperial(ctx, 5.75, 2.45, 0.3, 0.35)
    fill(ctx, 'rgba(4, 6, 16, 0.18)')
  },
  glow: (ctx) => {
    halo(ctx, 0, 0, 5.2, 'rgba(110, 160, 255, 0.4)', 'rgba(70, 110, 230, 0.16)', 'rgba(0, 0, 0, 0)')
    halo(
      ctx,
      STATION.x - 0.62,
      STATION.y - 0.78,
      0.7,
      'rgba(110, 255, 150, 0.6)',
      'rgba(0, 0, 0, 0)',
    )
    // Les réacteurs des croiseurs.
    halo(ctx, -6.4, 0.9, 0.6, 'rgba(120, 190, 255, 0.8)', 'rgba(0, 0, 0, 0)')
    halo(ctx, -9.3, -0.6, 0.4, 'rgba(120, 190, 255, 0.7)', 'rgba(0, 0, 0, 0)')
    // L'air de la lune, en liseré.
    ctx.strokeStyle = 'rgba(140, 255, 210, 0.35)'
    ctx.lineWidth = 0.14
    disc(ctx, -3.6, 9.4, 7.14)
    ctx.stroke()
  },
}
