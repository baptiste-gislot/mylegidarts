import type { BoardId } from '@/lib/rewards'
import { dice } from './easel'

type Ctx = CanvasRenderingContext2D
type Roll = () => number
const TAU = Math.PI * 2

/** Le fond d'une salle couvre 24 × 12 unités de scène ; la cible est au centre, y vers le bas. */
export const ROOM = { width: 24, height: 12 } as const
const [W, H] = [ROOM.width / 2, ROOM.height / 2]

const linear = (ctx: Ctx, from: [number, number], to: [number, number], ...colors: string[]) => {
  const made = ctx.createLinearGradient(...from, ...to)
  colors.forEach((color, i) => {
    made.addColorStop(i / (colors.length - 1), color)
  })
  return made
}
const halo = (ctx: Ctx, x: number, y: number, r: number, ...colors: string[]) => {
  const made = ctx.createRadialGradient(x, y, 0, x, y, r)
  colors.forEach((color, i) => {
    made.addColorStop(i / (colors.length - 1), color)
  })
  ctx.fillStyle = made
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
const fill = (ctx: Ctx, style: string | CanvasGradient) => {
  ctx.fillStyle = style
  ctx.fillRect(-W, -H, W * 2, H * 2)
}
const disc = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}
const shape = (ctx: Ctx, points: readonly (readonly [number, number])[]) => {
  ctx.beginPath()
  points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
}

/** Des lames de bois debout, veinées. */
function planks(ctx: Ctx, roll: Roll, y0: number, y1: number, light: string, dark: string) {
  for (let x = -W; x < W; x += 1.15) {
    ctx.fillStyle = linear(ctx, [x, 0], [x + 1.15, 0], dark, light, dark)
    ctx.fillRect(x, y0, 1.15, y1 - y0)
    ctx.lineWidth = 0.014
    for (let i = 0; i < 9; i++) {
      const at = x + 0.08 + roll() * 1
      ctx.strokeStyle = `rgba(0, 0, 0, ${0.12 + roll() * 0.2})`
      ctx.beginPath()
      ctx.moveTo(at, y0)
      ctx.bezierCurveTo(at + roll() * 0.3 - 0.15, y0 + 2, at + roll() * 0.3 - 0.15, y1 - 2, at, y1)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.fillRect(x - 0.02, y0, 0.04, y1 - y0)
  }
}

/** Les fissures partent de derrière la cible, comme si elle s'était plantée dans la roche. */
function cracks(ctx: Ctx, color: string, width: number) {
  const roll = dice(43)
  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const run = (x: number, y: number, angle: number, thick: number, depth: number) => {
    let [px, py, way, wide] = [x, y, angle, thick]
    const length = depth === 0 ? 17 : 5 + Math.floor(roll() * 5)
    for (let i = 0; i < length; i++) {
      way += (roll() - 0.5) * 1.05
      way += Math.sin(angle - way) * 0.35
      const step = 0.35 + roll() * 0.5
      const [nx, ny] = [px + Math.cos(way) * step, py + Math.sin(way) * step]
      ctx.lineWidth = Math.max(0.012, wide * width)
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(nx, ny)
      ctx.stroke()
      ;[px, py] = [nx, ny]
      wide *= 0.9
      if (depth < 2 && roll() > 0.72)
        run(px, py, way + (roll() > 0.5 ? 0.8 : -0.8), wide * 0.6, depth + 1)
    }
  }
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * TAU + roll() * 0.25
    run(Math.cos(angle) * 2.3, Math.sin(angle) * 2.3, angle, 0.11 + roll() * 0.07, 0)
  }
}

/** Un sommet : une face au soleil, une à l'ombre, et la neige qui descend dans les couloirs. */
function peak(ctx: Ctx, roll: Roll, x: number, y: number, half: number, tones: string[]) {
  const [lit, shade, snow, snowShade] = tones
  const height = H - y
  // L'arête descend du sommet en zigzag : elle sépare les deux faces.
  const spine: [number, number][] = [[x, y]]
  for (let i = 1; i <= 9; i++) {
    const t = i / 9
    spine.push([x + (roll() - 0.35) * half * 0.42 * t + (i % 2 ? 0.1 : -0.06), y + height * t])
  }
  for (const side of [-1, 1]) {
    const flank: [number, number][] = [[x, y]]
    for (let i = 1; i <= 14; i++) {
      const t = i / 14
      const bump = (roll() - 0.5) * half * 0.13
      flank.push([x + side * half * t ** 0.94 + bump, y + height * t + (roll() - 0.5) * 0.12])
    }
    ctx.fillStyle = side < 0 ? lit : shade
    shape(ctx, [...flank, ...[...spine].reverse()])
    ctx.fill()
    ctx.save()
    ctx.clip()
    // Les couloirs de neige, longs et étroits, jamais à la même hauteur.
    ctx.fillStyle = side < 0 ? snow : snowShade
    const teeth = 9
    const drip: [number, number][] = [[x - side * 0.8, y - 0.5]]
    for (let i = 0; i <= teeth; i++) {
      const t = i / teeth
      const reach = height * (0.2 + 0.1 * roll()) + (i % 2 ? height * (0.1 + roll() * 0.22) : 0)
      drip.push([x + side * half * (t * 1.05 - 0.12), y + reach + t * height * 0.16])
    }
    drip.push([x + side * half * 1.2, y - 0.5])
    shape(ctx, drip)
    ctx.fill()
    ctx.strokeStyle = 'rgba(16, 26, 60, 0.16)'
    ctx.lineWidth = 0.05
    for (let i = 0; i < 16; i++) {
      const [sx, sy] = [x + side * roll() * half, y + roll() * height]
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + side * (0.3 + roll() * 0.7), sy + 0.6 + roll())
      ctx.stroke()
    }
    ctx.restore()
  }
}

const LAMPS = [-9.2, -5.1, 5.1, 9.2]
const TORCHES = [-9.3, -5.9, 5.9, 9.3]

/** Les bouteilles du bar, alignées sur une étagère. */
function bottles(ctx: Ctx, roll: Roll, x0: number, x1: number, y: number) {
  const tints = ['#4f7a34', '#8a4a16', '#b6852b', '#2d5c46', '#7a1f1c', '#c9b48a']
  for (let x = x0; x < x1; x += 0.3 + roll() * 0.12) {
    const [tall, wide] = [0.75 + roll() * 0.4, 0.2 + roll() * 0.05]
    ctx.fillStyle = tints[Math.floor(roll() * tints.length)]
    ctx.beginPath()
    ctx.roundRect(x, y - tall * 0.62, wide, tall * 0.62, 0.04)
    ctx.roundRect(x + wide * 0.34, y - tall, wide * 0.32, tall * 0.45, 0.02)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 236, 190, 0.5)'
    ctx.fillRect(x + wide * 0.16, y - tall * 0.56, 0.026, tall * 0.42)
    ctx.fillStyle = 'rgba(238, 220, 180, 0.72)'
    ctx.fillRect(x + 0.02, y - tall * 0.38, wide - 0.04, tall * 0.18)
  }
}

function arches(ctx: Ctx, y: number, height: number, count: number) {
  const wide = (W * 2) / count
  for (let i = 0; i < count; i++) {
    const x = -W + (i + 0.5) * wide
    const half = wide * 0.31
    ctx.fillStyle = linear(ctx, [0, y - height], [0, y], '#1a0e08', '#3b2110')
    ctx.beginPath()
    ctx.moveTo(x - half, y)
    ctx.lineTo(x - half, y - height * 0.62)
    ctx.arc(x, y - height * 0.62, half, Math.PI, 0)
    ctx.lineTo(x + half, y)
    ctx.fill()
    ctx.strokeStyle = '#d3a469'
    ctx.lineWidth = 0.09
    ctx.stroke()
    ctx.fillStyle = 'rgba(255, 222, 168, 0.3)'
    ctx.fillRect(x - wide / 2 + 0.05, y - height, 0.12, height)
    ctx.fillStyle = 'rgba(40, 20, 8, 0.45)'
    ctx.fillRect(x + wide / 2 - 0.16, y - height, 0.16, height)
  }
}

/** La grille de l'arcade : elle file vers l'horizon. */
function grid(ctx: Ctx, color: string, width: number) {
  const horizon = 2.1
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  for (let i = -22; i <= 22; i++) {
    ctx.moveTo(i * 0.42, horizon)
    ctx.lineTo(i * 2.6, H)
  }
  for (let i = 0; i < 11; i++) {
    const y = horizon + (H - horizon) * (i / 10) ** 2.1
    ctx.moveTo(-W, y)
    ctx.lineTo(W, y)
  }
  ctx.stroke()
}

/** Les petits envahisseurs, point par point. */
const INVADER = [
  '00100000100',
  '00010001000',
  '00111111100',
  '01101110110',
  '11111111111',
  '10111111101',
  '10100000101',
  '00011011000',
]
function invader(ctx: Ctx, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color
  INVADER.forEach((row, j) => {
    ;[...row].forEach((bit, i) => {
      if (bit === '1') ctx.fillRect(x + i * size, y + j * size, size * 1.04, size * 1.04)
    })
  })
}

/** Des rayons depuis la cible. */
function rays(ctx: Ctx, count: number, color: string, share: number) {
  const beam = ctx.createRadialGradient(0, 0, 2.4, 0, 0, 13)
  beam.addColorStop(0, color)
  beam.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = beam
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU
    const half = (TAU / count) * share * (i % 2 ? 0.55 : 1) * 0.5
    shape(ctx, [
      [0, 0],
      [Math.cos(a - half) * 15, Math.sin(a - half) * 15],
      [Math.cos(a + half) * 15, Math.sin(a + half) * 15],
    ])
    ctx.fill()
  }
}

interface RoomArt {
  /** Le fond, opaque. */
  wall: (ctx: Ctx, roll: Roll) => void
  /** Ce qui éclaire : lave, torches, néons. Respire, et s'embrase à chaque impact. */
  glow: (ctx: Ctx, roll: Roll) => void
}

export const ROOM_ART: Record<BoardId, RoomArt> = {
  /** L'atelier d'un maître armurier : noyer et rosace de laiton gravée au tour. */
  laiton: {
    wall: (ctx, roll) => {
      fill(ctx, '#150d07')
      planks(ctx, roll, -H, H, '#3d2616', '#1f1209')
      ctx.lineWidth = 0.02
      for (const [rx, ry, turns, color] of [
        [5.5, 3.1, 40, 'rgba(226, 176, 88, 0.62)'],
        [3.7, 2.9, 30, 'rgba(255, 220, 140, 0.55)'],
      ] as const) {
        ctx.strokeStyle = color
        for (let i = 0; i < turns; i++) {
          ctx.beginPath()
          ctx.ellipse(0, 0, rx, ry, (i / turns) * Math.PI, 0, TAU)
          ctx.stroke()
        }
      }
      for (const [r, width] of [
        [5.62, 0.1],
        [5.8, 0.03],
      ]) {
        ctx.strokeStyle = '#c4913f'
        ctx.lineWidth = width
        disc(ctx, 0, 0, r)
        ctx.stroke()
      }
      // Les platines vissées, de part et d'autre.
      for (const side of [-1, 1]) {
        for (const y of [-3.6, 0, 3.6]) {
          const x = side * 8.6
          ctx.fillStyle = linear(
            ctx,
            [x - 1.5, y - 1],
            [x + 1.5, y + 1],
            '#8a6127',
            '#e0b45f',
            '#7d5520',
          )
          ctx.beginPath()
          ctx.roundRect(x - 1.55, y - 1.35, 3.1, 2.7, 0.24)
          ctx.fill()
          ctx.strokeStyle = 'rgba(60, 34, 8, 0.75)'
          ctx.lineWidth = 0.035
          ctx.beginPath()
          ctx.roundRect(x - 1.36, y - 1.16, 2.72, 2.32, 0.16)
          ctx.stroke()
          for (let i = 0; i < 12; i++) {
            ctx.beginPath()
            ctx.ellipse(x, y, 0.95, 0.42, (i / 12) * Math.PI, 0, TAU)
            ctx.stroke()
          }
          for (const [dx, dy] of [
            [-1.2, -1],
            [1.2, -1],
            [-1.2, 1],
            [1.2, 1],
          ]) {
            ctx.fillStyle = '#4f340f'
            disc(ctx, x + dx, y + dy, 0.1)
            ctx.fill()
          }
        }
      }
    },
    glow: (ctx) => {
      halo(
        ctx,
        0,
        0,
        6.4,
        'rgba(255, 190, 90, 0.42)',
        'rgba(210, 130, 40, 0.2)',
        'rgba(0, 0, 0, 0)',
      )
      for (const x of [-8.6, 8.6])
        halo(ctx, x, -5.4, 4.4, 'rgba(255, 200, 110, 0.6)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** Une caverne de basalte, que la cible a fendue jusqu'à la lave. */
  volcan: {
    wall: (ctx, roll) => {
      fill(ctx, linear(ctx, [0, -H], [0, H], '#120b0d', '#1d1011', '#4a150a'))
      for (let i = 0; i < 260; i++) {
        const [x, y, r] = [(roll() - 0.5) * 24, (roll() - 0.5) * 12, 0.4 + roll() * 0.9]
        const shade = 16 + roll() * 34
        ctx.fillStyle = `rgba(${shade + 12}, ${shade}, ${shade}, 0.72)`
        const sides = 5 + Math.floor(roll() * 3)
        const turn = roll() * TAU
        shape(
          ctx,
          Array.from({ length: sides }, (_, k) => {
            const a = turn + (k / sides) * TAU
            return [x + Math.cos(a) * r, y + Math.sin(a) * r * 1.2] as const
          }),
        )
        ctx.fill()
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'
        ctx.lineWidth = 0.03
        ctx.stroke()
      }
      cracks(ctx, '#7c1c06', 1.5)
      cracks(ctx, '#ff7a1c', 0.7)
      cracks(ctx, '#ffe08a', 0.26)
    },
    glow: (ctx) => {
      ctx.filter = 'blur(9px)'
      cracks(ctx, 'rgba(255, 84, 16, 0.95)', 3.1)
      ctx.filter = 'none'
      ctx.fillStyle = linear(ctx, [0, 2], [0, H], 'rgba(255, 70, 10, 0)', 'rgba(255, 96, 20, 0.75)')
      ctx.fillRect(-W, 2, W * 2, H)
      halo(ctx, 0, 0, 5, 'rgba(255, 90, 20, 0.6)', 'rgba(255, 60, 10, 0.24)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** Au cœur d'une montre : le cadran soleillé, ses index, et la minuterie. */
  horlogerie: {
    wall: (ctx) => {
      fill(ctx, '#0a1226')
      for (let i = 0; i < 360; i++) {
        const a = (i / 360) * TAU
        const sheen = 0.5 + 0.5 * Math.cos(a * 4 + 0.6)
        ctx.fillStyle = `rgba(${70 + sheen * 90}, ${100 + sheen * 100}, ${160 + sheen * 80}, ${0.1 + sheen * 0.16})`
        shape(ctx, [
          [0, 0],
          [Math.cos(a) * 15, Math.sin(a) * 15],
          [Math.cos(a + 0.0175) * 15, Math.sin(a + 0.0175) * 15],
        ])
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(222, 232, 248, 0.75)'
      for (const [r, width] of [
        [3.05, 0.02],
        [3.7, 0.02],
        [4.85, 0.045],
      ]) {
        ctx.lineWidth = width
        disc(ctx, 0, 0, r)
        ctx.stroke()
      }
      for (let i = 0; i < 60; i++) {
        ctx.save()
        ctx.rotate((i / 60) * TAU)
        const hour = i % 5 === 0
        ctx.fillStyle = hour
          ? linear(ctx, [-0.12, 0], [0.12, 0], '#9fb0cc', '#ffffff', '#8595b3')
          : 'rgba(222, 232, 248, 0.8)'
        if (hour) ctx.fillRect(-0.12, -4.7, 0.24, 0.9)
        else ctx.fillRect(-0.025, -4.7, 0.05, 0.3)
        ctx.restore()
      }
    },
    glow: (ctx) => {
      halo(ctx, 0, 0, 6, 'rgba(130, 170, 255, 0.4)', 'rgba(90, 130, 230, 0.2)', 'rgba(0, 0, 0, 0)')
      halo(ctx, -7, -5, 6, 'rgba(190, 214, 255, 0.36)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** Le crépuscule en altitude : trois chaînes, la neige qui rosit sur les crêtes. */
  montagne: {
    wall: (ctx, roll) => {
      fill(
        ctx,
        linear(ctx, [0, -H], [0, 3.6], '#101d44', '#2f4785', '#7c6fae', '#e79a86', '#ffd0a0'),
      )
      for (let i = 0; i < 220; i++) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.2 + roll() * 0.7})`
        disc(ctx, (roll() - 0.5) * 24, -H + roll() * 5, 0.012 + roll() * 0.024)
        ctx.fill()
      }
      const chains = [
        {
          tones: ['#a27fae', '#5d5f9e', '#ffd9d0', '#9a92cc'],
          peaks: [
            [-10.6, -1.5, 3.6],
            [-6.4, -2.3, 3.8],
            [-2.6, -1.2, 3.2],
            [3, -1.5, 3.4],
            [6, -0.9, 2.8],
            [10.2, -1.9, 3.8],
          ],
        },
        {
          tones: ['#5a6aa6', '#273a70', '#fff3ee', '#8fa9dc'],
          peaks: [
            [-8.7, -0.1, 4.2],
            [-4.4, 0.9, 3.4],
            [4.5, 0.1, 3.5],
            [8.3, -0.6, 4.3],
            [12, 0.8, 3.2],
          ],
        },
        {
          tones: ['#2c437c', '#13234a', '#c9dcf7', '#4e6ba8'],
          peaks: [
            [-11.4, 2.3, 3.4],
            [-6.4, 2.7, 3.6],
            [-1, 3.6, 3.6],
            [5.8, 2.6, 3.7],
            [10.6, 2.1, 3.4],
          ],
        },
      ]
      for (const { tones, peaks } of chains) {
        for (const [x, y, half] of peaks) peak(ctx, roll, x, y, half, tones)
        // Une nappe de brume détache chaque chaîne de la suivante.
        ctx.fillStyle = linear(
          ctx,
          [0, 1.4],
          [0, H],
          'rgba(255, 196, 170, 0)',
          'rgba(190, 170, 214, 0.4)',
        )
        ctx.fillRect(-W, 1.4, W * 2, H)
      }
      ctx.fillStyle = '#0a1730'
      for (let x = -W; x < W; x += 0.32 + roll() * 0.25) {
        const tall = 0.7 + roll() * 1.1
        for (let k = 0; k < 4; k++) {
          const [y, wide] = [H - (tall * k) / 4.4, 0.34 * (1 - k * 0.2)]
          shape(ctx, [
            [x - wide, y],
            [x, y - tall * 0.42],
            [x + wide, y],
          ])
          ctx.fill()
        }
      }
      // La neige éclaire moins que la cible.
      fill(ctx, 'rgba(18, 20, 62, 0.3)')
    },
    glow: (ctx) => {
      ctx.fillStyle = linear(
        ctx,
        [0, -1.5],
        [0, 3.4],
        'rgba(255, 150, 110, 0)',
        'rgba(255, 164, 120, 0.42)',
        'rgba(255, 150, 110, 0)',
      )
      ctx.fillRect(-W, -1.5, W * 2, 5)
      halo(
        ctx,
        7.6,
        -4,
        2.6,
        'rgba(236, 244, 255, 0.95)',
        'rgba(160, 190, 255, 0.2)',
        'rgba(0, 0, 0, 0)',
      )
      ctx.fillStyle = 'rgba(250, 252, 255, 1)'
      disc(ctx, 7.6, -4, 0.5)
      ctx.fill()
    },
  },

  /** Un pub anglais : brique, boiseries, bouteilles et lampes de billard. */
  pub: {
    wall: (ctx, roll) => {
      fill(ctx, '#2a130d')
      for (let row = 0; row < 26; row++) {
        for (let col = -1; col < 27; col++) {
          const shade = roll()
          ctx.fillStyle = `rgb(${82 + shade * 46}, ${34 + shade * 20}, ${24 + shade * 13})`
          ctx.fillRect(-W + col * 0.92 + (row % 2) * 0.46, -H + row * 0.32, 0.87, 0.275)
        }
      }
      planks(ctx, roll, 1.9, H, '#5b3420', '#2c170d')
      ctx.fillStyle = linear(ctx, [0, 1.6], [0, 2], '#8b5631', '#3a1f11')
      ctx.fillRect(-W, 1.6, W * 2, 0.34)
      for (const side of [-1, 1]) {
        for (const y of [-0.3, 1.6]) {
          const [x0, x1] = side < 0 ? [-10.6, -3.7] : [3.7, 10.6]
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
          ctx.fillRect(x0, y - 1.5, x1 - x0, 1.5)
          bottles(ctx, roll, x0 + 0.15, x1 - 0.3, y)
          ctx.fillStyle = '#7a4a28'
          ctx.fillRect(x0 - 0.1, y, x1 - x0 + 0.2, 0.12)
        }
      }
      for (const x of LAMPS) {
        ctx.strokeStyle = '#c79d55'
        ctx.lineWidth = 0.05
        ctx.beginPath()
        ctx.moveTo(x, -H)
        ctx.lineTo(x, -3.7)
        ctx.stroke()
        ctx.fillStyle = linear(ctx, [x - 1, 0], [x + 1, 0], '#0c3b24', '#2f9a62', '#0c3b24')
        shape(ctx, [
          [x - 0.36, -3.8],
          [x + 0.36, -3.8],
          [x + 1, -3],
          [x - 1, -3],
        ])
        ctx.fill()
        ctx.fillStyle = '#fff0c0'
        ctx.beginPath()
        ctx.ellipse(x, -2.99, 0.9, 0.09, 0, 0, TAU)
        ctx.fill()
      }
    },
    glow: (ctx) => {
      for (const x of LAMPS) {
        halo(
          ctx,
          x,
          -2.6,
          3.6,
          'rgba(255, 206, 120, 0.72)',
          'rgba(255, 160, 60, 0.2)',
          'rgba(0, 0, 0, 0)',
        )
      }
      halo(ctx, 0, 0, 5.4, 'rgba(255, 176, 90, 0.36)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** L'arène au couchant : deux rangs d'arches, des torches et des étendards. */
  arene: {
    wall: (ctx, roll) => {
      fill(ctx, linear(ctx, [0, -H], [0, H], '#c26a34', '#a4683a', '#6e4122'))
      arches(ctx, -1.5, 3.7, 9)
      arches(ctx, 3.1, 4.1, 9)
      for (const y of [-5.35, -1.5, 3.1]) {
        ctx.fillStyle = linear(ctx, [0, y], [0, y + 0.42], '#e5b980', '#8a5730')
        ctx.fillRect(-W, y, W * 2, 0.42)
      }
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = `rgba(${roll() > 0.5 ? '255, 226, 180' : '40, 18, 6'}, ${roll() * 0.12})`
        ctx.fillRect(
          (roll() - 0.5) * 24,
          (roll() - 0.5) * 12,
          0.1 + roll() * 0.6,
          0.04 + roll() * 0.1,
        )
      }
      ctx.fillStyle = linear(ctx, [0, 3.5], [0, H], '#c4925a', '#7a4d28')
      ctx.fillRect(-W, 3.5, W * 2, H - 3.5)
      for (const x of [-7.6, 7.6]) {
        ctx.fillStyle = linear(ctx, [x - 0.8, 0], [x + 0.8, 0], '#6d0f12', '#b71f22', '#6d0f12')
        shape(ctx, [
          [x - 0.75, -4.8],
          [x + 0.75, -4.8],
          [x + 0.75, 0.9],
          [x, 1.5],
          [x - 0.75, 0.9],
        ])
        ctx.fill()
        ctx.strokeStyle = '#e8b752'
        ctx.lineWidth = 0.07
        ctx.stroke()
        disc(ctx, x, -2.2, 0.46)
        ctx.stroke()
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU
          ctx.beginPath()
          ctx.moveTo(x + Math.cos(a) * 0.16, -2.2 + Math.sin(a) * 0.16)
          ctx.lineTo(x + Math.cos(a) * 0.4, -2.2 + Math.sin(a) * 0.4)
          ctx.stroke()
        }
      }
      for (const x of TORCHES) {
        ctx.fillStyle = '#2b1609'
        shape(ctx, [
          [x - 0.2, 0.5],
          [x + 0.2, 0.5],
          [x + 0.07, 1.7],
          [x - 0.07, 1.7],
        ])
        ctx.fill()
        for (const [color, size] of [
          ['#ff7a1a', 1],
          ['#ffd45c', 0.62],
          ['#fff7d6', 0.3],
        ] as const) {
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.moveTo(x - 0.26 * size, 0.5)
          ctx.bezierCurveTo(x - 0.4 * size, 0, x - 0.04, -0.2 * size, x + 0.04, 0.5 - 1.25 * size)
          ctx.bezierCurveTo(x + 0.12, -0.1 * size, x + 0.42 * size, 0.1, x + 0.26 * size, 0.5)
          ctx.fill()
        }
      }
      // Le contre-jour : la cible reste le point le plus clair.
      fill(ctx, 'rgba(38, 14, 6, 0.42)')
    },
    glow: (ctx) => {
      for (const x of TORCHES) {
        halo(
          ctx,
          x,
          0,
          2.9,
          'rgba(255, 176, 70, 0.95)',
          'rgba(255, 110, 30, 0.28)',
          'rgba(0, 0, 0, 0)',
        )
      }
      halo(ctx, 0, 0, 5.4, 'rgba(255, 170, 80, 0.4)', 'rgba(0, 0, 0, 0)')
    },
  },

  /** Une salle d'arcade : soleil rayé, ville au loin, grille et envahisseurs. */
  arcade: {
    wall: (ctx, roll) => {
      fill(ctx, linear(ctx, [0, -H], [0, 2.1], '#07031a', '#1d0b4c', '#5a1378'))
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = `rgba(210, 220, 255, ${0.2 + roll() * 0.7})`
        ctx.fillRect((roll() - 0.5) * 24, -H + roll() * 7, 0.045, 0.045)
      }
      ctx.save()
      disc(ctx, 0, 0, 4.5)
      ctx.clip()
      ctx.fillStyle = linear(ctx, [0, -4.5], [0, 2.4], '#ffd84a', '#ff7a4a', '#ff2f9e')
      ctx.fillRect(-5, -5, 10, 10)
      ctx.fillStyle = '#2a0d58'
      for (let i = 0; i < 9; i++) ctx.fillRect(-5, -1.6 + i * 0.46, 10, 0.05 + i * 0.03)
      ctx.restore()
      for (let x = -W; x < W; ) {
        const [wide, tall] = [0.5 + roll() * 0.8, 0.5 + roll() * 2 * Math.min(1, Math.abs(x) / 7)]
        ctx.fillStyle = '#0c0526'
        ctx.fillRect(x, 2.1 - tall, wide, tall)
        ctx.fillStyle = roll() > 0.5 ? '#29e3f2' : '#ff5fb8'
        for (let k = 0; k < tall * 7; k++) {
          ctx.fillRect(x + 0.08 + roll() * (wide - 0.2), 2 - roll() * (tall - 0.1), 0.05, 0.05)
        }
        x += wide + 0.04
      }
      ctx.fillStyle = linear(ctx, [0, 2.1], [0, H], '#1c0944', '#05020f')
      ctx.fillRect(-W, 2.1, W * 2, H)
      grid(ctx, '#ff4fb4', 0.035)
      for (const [x, y, color] of [
        [-9.6, -4.4, '#29e3f2'],
        [-7.2, -3.1, '#ff5fb8'],
        [5.9, -3.7, '#f7ff5c'],
        [8.4, -4.7, '#29e3f2'],
        [9.2, -1.9, '#ff5fb8'],
        [-10.4, -1.7, '#f7ff5c'],
      ] as const) {
        invader(ctx, x, y, 0.095, color)
      }
    },
    glow: (ctx) => {
      halo(ctx, 0, 0, 6.6, 'rgba(255, 90, 170, 0.6)', 'rgba(255, 60, 160, 0.3)', 'rgba(0, 0, 0, 0)')
      ctx.filter = 'blur(4px)'
      grid(ctx, 'rgba(255, 70, 190, 0.85)', 0.12)
      ctx.filter = 'none'
      ctx.fillStyle = 'rgba(80, 236, 255, 0.55)'
      ctx.fillRect(-W, 2.05, W * 2, 0.1)
    },
  },

  /** Le soir de la grande finale : rideau bleu nuit, rayons et dorures. */
  finale: {
    wall: (ctx) => {
      for (let x = -W; x < W; x += 0.86) {
        ctx.fillStyle = linear(
          ctx,
          [x, 0],
          [x + 0.86, 0],
          '#071038',
          '#1c3d9e',
          '#0a1a52',
          '#071038',
        )
        ctx.fillRect(x, -H, 0.88, H * 2)
      }
      rays(ctx, 36, 'rgba(255, 206, 96, 0.5)', 0.42)
      // Le lambrequin, en festons bordés d'or.
      for (let x = -W; x < W; x += 2.4) {
        ctx.fillStyle = linear(ctx, [0, -H], [0, -3.6], '#0a1a52', '#2a55c8')
        ctx.beginPath()
        ctx.moveTo(x, -H)
        ctx.lineTo(x, -4.7)
        ctx.quadraticCurveTo(x + 1.2, -3.1, x + 2.4, -4.7)
        ctx.lineTo(x + 2.4, -H)
        ctx.fill()
        ctx.strokeStyle = '#f0c052'
        ctx.lineWidth = 0.13
        ctx.beginPath()
        ctx.moveTo(x, -4.7)
        ctx.quadraticCurveTo(x + 1.2, -3.1, x + 2.4, -4.7)
        ctx.stroke()
        ctx.fillStyle = '#ffd977'
        disc(ctx, x, -4.55, 0.16)
        ctx.fill()
      }
      for (const side of [-1, 1]) {
        const x = side * 10.4
        ctx.fillStyle = linear(ctx, [x - 0.8, 0], [x + 0.8, 0], '#7c5414', '#ffd977', '#8f6119')
        ctx.fillRect(x - 0.62, -4.4, 1.24, 10)
        ctx.fillRect(x - 0.9, -4.7, 1.8, 0.42)
        ctx.fillStyle = 'rgba(60, 34, 4, 0.45)'
        for (let k = -2; k <= 2; k++) ctx.fillRect(x + k * 0.22 - 0.02, -4.2, 0.04, 10)
      }
    },
    glow: (ctx) => {
      rays(ctx, 18, 'rgba(255, 214, 120, 0.6)', 0.5)
      halo(
        ctx,
        0,
        0,
        5.2,
        'rgba(255, 210, 120, 0.55)',
        'rgba(90, 130, 255, 0.24)',
        'rgba(0, 0, 0, 0)',
      )
    },
  },

  /** Au large de tout : nébuleuse, planète aux anneaux et sa lune. */
  espace: {
    wall: (ctx, roll) => {
      fill(ctx, '#05040f')
      ctx.globalCompositeOperation = 'lighter'
      const mist = ['#3a1a78', '#152f86', '#7a1a5e', '#0f5a70', '#2c1466']
      for (let i = 0; i < 90; i++) {
        const along = (roll() - 0.5) * 26
        const y = along * 0.24 + (roll() - 0.5) * 6
        const color = mist[Math.floor(roll() * mist.length)]
        ctx.globalAlpha = 0.1 + roll() * 0.12
        halo(ctx, along, y, 1.2 + roll() * 3, color, 'rgba(0, 0, 0, 0)')
      }
      ctx.globalAlpha = 1
      for (let i = 0; i < 1300; i++) {
        ctx.fillStyle = `rgba(${200 + roll() * 55}, ${210 + roll() * 45}, 255, ${0.15 + roll() ** 3 * 0.85})`
        disc(ctx, (roll() - 0.5) * 24, (roll() - 0.5) * 12, 0.009 + roll() ** 6 * 0.045)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'source-over'
      const planet = (x: number, y: number, r: number, bands: string[], ringed: boolean) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(-0.42)
        const hoop = (from: number, to: number) => {
          for (const [scale, color] of [
            [1.55, 'rgba(255, 220, 190, 0.7)'],
            [1.78, 'rgba(206, 170, 230, 0.55)'],
            [2, 'rgba(255, 220, 190, 0.32)'],
          ] as const) {
            ctx.strokeStyle = color
            ctx.lineWidth = r * 0.11
            ctx.beginPath()
            ctx.ellipse(0, 0, r * scale, r * scale * 0.27, 0, from, to)
            ctx.stroke()
          }
        }
        if (ringed) hoop(Math.PI, TAU)
        ctx.save()
        disc(ctx, 0, 0, r)
        ctx.clip()
        ctx.fillStyle = linear(ctx, [0, -r], [0, r], ...bands)
        ctx.fillRect(-r, -r, r * 2, r * 2)
        const night = ctx.createRadialGradient(-r * 0.55, -r * 0.5, r * 0.2, 0, 0, r * 1.35)
        night.addColorStop(0, 'rgba(0, 0, 0, 0)')
        night.addColorStop(1, 'rgba(4, 2, 16, 0.94)')
        ctx.fillStyle = night
        ctx.fillRect(-r, -r, r * 2, r * 2)
        ctx.restore()
        if (ringed) hoop(0, Math.PI)
        ctx.restore()
      }
      planet(7.6, -2.5, 1.5, ['#ffd9a0', '#e88a6a', '#ffcf9a', '#c2607a', '#f0a87a'], true)
      planet(-8.4, 2.6, 0.72, ['#cfe0ff', '#8fa6d8', '#bcd0f2'], false)
      planet(-6.1, -3.9, 0.3, ['#ffc2b0', '#b0607a'], false)
    },
    glow: (ctx, roll) => {
      for (const [x, y, r, color] of [
        [-5.4, -1.6, 4.6, 'rgba(126, 60, 226, 0.42)'],
        [5.6, 2.6, 4.8, 'rgba(40, 130, 230, 0.4)'],
        [0, 0, 4.8, 'rgba(150, 120, 255, 0.44)'],
      ] as const) {
        halo(ctx, x, y, r, color, 'rgba(0, 0, 0, 0)')
      }
      for (let i = 0; i < 34; i++) {
        halo(
          ctx,
          (roll() - 0.5) * 23,
          (roll() - 0.5) * 11,
          0.14 + roll() * 0.2,
          '#ffffff',
          'rgba(0, 0, 0, 0)',
        )
      }
    },
  },
}

/** Peint un fond, éteint vers les bords pour se perdre dans la salle. */
export function paintRoom(ctx: Ctx, id: BoardId, part: keyof RoomArt, dusk: string): void {
  const { width } = ctx.canvas
  const scale = width / ROOM.width
  ctx.setTransform(scale, 0, 0, scale, width / 2, ctx.canvas.height / 2)
  ctx.save()
  ROOM_ART[id][part](ctx, dice(7))
  ctx.restore()
  if (part === 'glow') ctx.globalCompositeOperation = 'destination-out'
  const veil = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 1)
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(dusk.slice(at, at + 2), 16))
  veil.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`)
  veil.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.3)`)
  veil.addColorStop(1, `rgba(${r}, ${g}, ${b}, 1)`)
  ctx.scale(W, H * 1.12)
  ctx.fillStyle = veil
  ctx.fillRect(-1, -1, 2, 2)
}
