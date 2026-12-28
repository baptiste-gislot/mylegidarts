import type { Rare } from '@/lib/dartSkins'
import {
  type Art,
  dice,
  disc,
  type Easel,
  HEIGHT,
  type Ink,
  oval,
  poly,
  rect,
  star,
  WIDTH,
  wholeFace,
} from './easel'

const GOLD = { rough: 0.24, metal: 1 } as const

/** Un fond de velours, d'émail ou de nuit : du centre éclairé vers les bords sombres. */
const ground = (easel: Easel, light: string, dark: string, finish: Omit<Ink, 'color'>) =>
  easel.fill(wholeFace(), { color: easel.glow(110, 290, 380, light, dark), ...finish })

function stars(easel: Easel, count: number, seed: number) {
  const roll = dice(seed)
  for (let i = 0; i < count; i++) {
    const [x, y, size] = [roll() * WIDTH, roll() * HEIGHT, roll()]
    easel.fill(size > 0.93 ? star(x, y, 11, 4, 0.2) : disc(x, y, 0.8 + size * 1.8), {
      color: `rgba(255, 255, 255, ${0.5 + size / 2})`,
    })
  }
}

/** Une langue de feu, du bas vers sa pointe. */
function flame(x: number, base: number, width: number, reach: number, lean: number) {
  const path = new Path2D()
  const tip = base - reach
  path.moveTo(x - width / 2, base)
  path.bezierCurveTo(
    x - width * 0.75,
    base - reach * 0.35,
    x + lean - width * 0.1,
    base - reach * 0.5,
    x + lean,
    tip,
  )
  path.bezierCurveTo(
    x + lean + width * 0.12,
    base - reach * 0.55,
    x + width * 0.75,
    base - reach * 0.4,
    x + width / 2,
    base,
  )
  path.closePath()
  return path
}

function clover(easel: Easel, x: number, y: number, size: number, leaf: Ink, vein?: Ink) {
  easel.line(
    poly(
      [
        [x, y],
        [x + size * 0.28, y + size * 1.05],
      ],
      false,
    ),
    size * 0.14,
    leaf,
  )
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4
    // Une feuille en cœur : deux lobes et leur pointe au centre.
    for (const side of [-0.38, 0.38]) {
      easel.fill(
        disc(
          x + Math.cos(angle + side) * size * 0.56,
          y + Math.sin(angle + side) * size * 0.56,
          size * 0.29,
        ),
        leaf,
      )
    }
    easel.fill(
      poly([
        [x, y],
        [x + Math.cos(angle - 0.8) * size * 0.6, y + Math.sin(angle - 0.8) * size * 0.6],
        [x + Math.cos(angle) * size * 0.62, y + Math.sin(angle) * size * 0.62],
        [x + Math.cos(angle + 0.8) * size * 0.6, y + Math.sin(angle + 0.8) * size * 0.6],
      ]),
      leaf,
    )
    if (vein) {
      easel.line(
        poly(
          [
            [x + Math.cos(angle) * size * 0.12, y + Math.sin(angle) * size * 0.12],
            [x + Math.cos(angle) * size * 0.58, y + Math.sin(angle) * size * 0.58],
          ],
          false,
        ),
        size * 0.05,
        vein,
      )
    }
  }
}

export const PRESTIGE_ART = {
  /** Une table de diamant : des facettes qui prennent la lumière une à une. */
  diamant: (easel) => {
    ground(easel, '#f6fdff', '#8fcfee', { rough: 0.05, metal: 0.55 })
    const roll = dice(91)
    const [cx, cy] = [WIDTH / 2, HEIGHT / 2]
    const tones = ['#ffffff', '#cfeefc', '#a4dcf4', '#e6f8ff', '#7cc4e8', '#d9ccff']
    const ring = (count: number, rx: number, ry: number, shift = 0) =>
      Array.from({ length: count }, (_, i) => {
        const angle = ((i + shift) / count) * Math.PI * 2
        return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry] as const
      })
    const facet = (...points: (readonly [number, number])[]) => {
      const tone = tones[Math.floor(roll() * tones.length)]
      easel.fill(poly(points), {
        color: tone,
        rough: 0.03,
        metal: 0.5,
        height: 0.35 + roll() * 0.4,
      })
      easel.line(poly(points), 1.6, { color: 'rgba(255, 255, 255, 0.9)', rough: 0.02, metal: 1 })
    }
    const table = ring(8, 52, 124)
    const belt = ring(8, 104, 244, 0.5)
    const rim = ring(16, 190, 430)
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8
      facet(table[i], table[next], belt[i])
      facet(belt[i], table[next], belt[next])
      facet(belt[i], rim[i * 2 + 1], rim[(i * 2 + 2) % 16])
      facet(belt[i], rim[i * 2 + 1], rim[i * 2])
      facet(belt[i], rim[(i * 2 + 2) % 16], belt[next])
    }
    easel.fill(poly(table), {
      color: easel.blend([cx - 50, cy - 120], [cx + 50, cy + 120], '#ffffff', '#bfe8fa', '#ffffff'),
      rough: 0.02,
      metal: 0.6,
      height: 0.8,
    })
    for (const [x, y, size] of [
      [92, 214, 26],
      [170, 402, 18],
      [204, 120, 13],
    ]) {
      easel.fill(star(x, y, size, 4, 0.12), { color: '#ffffff', rough: 0.02 })
    }
  },
  /** Un lingot gravé d'un soleil. */
  or: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#fff0a0', '#ffc02e', '#ffe680', '#f0a31a'),
      ...GOLD,
    })
    const groove: Ink = { color: '#a96808', rough: 0.45, metal: 1, height: 0.1 }
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2
      const [near, far] = [i % 2 === 0 ? 74 : 92, 460]
      easel.line(
        poly(
          [
            [110 + Math.cos(angle) * near, 290 + Math.sin(angle) * near],
            [110 + Math.cos(angle) * far, 290 + Math.sin(angle) * far],
          ],
          false,
        ),
        i % 2 === 0 ? 5 : 2.5,
        groove,
      )
    }
    easel.fill(disc(110, 290, 62), { color: '#ffe9a0', rough: 0.12, metal: 1, height: 1 })
    easel.line(disc(110, 290, 48), 4, groove)
    easel.fill(star(110, 290, 38, 5), groove)
  },

  /** Trois rideaux de feu sur un fond de braise. */
  flammes: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [0, HEIGHT], '#0d070b', '#2a0b0c'),
      rough: 0.3,
    })
    const curtain = (color: Ink, reach: number, count: number, shift: number) => {
      for (let i = -1; i <= count; i++) {
        const width = (WIDTH / count) * 1.5
        const tall = reach * (i % 2 === 0 ? 1 : 0.72)
        easel.fill(flame((i + shift) * (WIDTH / count), HEIGHT, width, tall, 26), color)
      }
    }
    curtain(
      { color: easel.blend([0, 60], [0, HEIGHT], '#ff3b1f', '#a80f12'), height: 0.6, rough: 0.25 },
      530,
      3,
      0.3,
    )
    curtain(
      { color: easel.blend([0, 190], [0, HEIGHT], '#ffb02e', '#ff5a14'), height: 0.75 },
      400,
      3,
      0.55,
    )
    curtain(
      { color: easel.blend([0, 320], [0, HEIGHT], '#fff3a8', '#ffc02e'), height: 0.95 },
      270,
      4,
      0.4,
    )
    const roll = dice(7)
    for (let i = 0; i < 26; i++) {
      easel.fill(disc(roll() * WIDTH, 60 + roll() * 330, 1.5 + roll() * 3.5), {
        color: '#ffcf5a',
        height: 0.9,
      })
    }
  },

  /** Le drapeau d'arrivée, qui ondule. */
  damier: (easel) => {
    easel.fill(wholeFace(), { color: '#f6f7fc', rough: 0.3, height: 0.6 })
    const at = (i: number, j: number) =>
      [i * 52 + Math.sin(j * 0.75) * 15 - 10, j * 52 + Math.sin(i * 1.1) * 13 - 10] as const
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 13; j++) {
        if ((i + j) % 2 === 0) continue
        easel.fill(poly([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]), {
          color: '#0c0e16',
          rough: 0.14,
          height: 0.4,
        })
      }
    }
    // Les plis du tissu.
    for (let j = 0; j < 4; j++) {
      const y = j * 218 - 60
      easel.fill(rect(0, y, WIDTH, 109), {
        color: easel.blend([0, y], [0, y + 109], 'rgba(8,12,34,0)', 'rgba(8,12,34,0.34)'),
      })
    }
  },

  /** Une fibre tressée sous vernis, soulignée de rouge. */
  carbone: (easel) => {
    const cell = 16
    for (let i = 0; i < WIDTH / cell; i++) {
      for (let j = 0; j < HEIGHT / cell; j++) {
        const over = (i + j) % 4 < 2
        const [x, y] = [i * cell, j * cell]
        easel.fill(rect(x, y, cell, cell), {
          color: over
            ? easel.blend([x, y], [x + cell, y], '#15171b', '#5b626d', '#15171b')
            : easel.blend([x, y], [x, y + cell], '#08090b', '#2b2f36', '#08090b'),
          rough: over ? 0.32 : 0.5,
          metal: 0.55,
          height: over ? 0.62 : 0.4,
        })
      }
    }
    for (const [y, width, color] of [
      [250, 30, '#e3342b'],
      [296, 10, '#f3f5fb'],
      [320, 10, '#e3342b'],
    ] as const) {
      easel.line(
        poly(
          [
            [-20, y + 90],
            [WIDTH + 20, y - 70],
          ],
          false,
        ),
        width,
        { color, rough: 0.25, metal: 0, height: 0.7 },
      )
    }
  },

  /** Des trèfles d'or sertis dans un émail vert. */
  trefle: (easel) => {
    ground(easel, '#17a35a', '#04381f', { rough: 0.22 })
    for (let i = -8; i < 14; i++) {
      for (const lean of [1, -1]) {
        easel.line(
          poly(
            [
              [0, i * 62],
              [WIDTH, i * 62 + lean * 220],
            ],
            false,
          ),
          2,
          { color: 'rgba(240, 200, 90, 0.5)', height: 0.58 },
        )
      }
    }
    const gold: Ink = { color: '#f6c948', ...GOLD, height: 0.95 }
    const vein: Ink = { color: '#9a6a10', rough: 0.5, metal: 1, height: 0.5 }
    clover(
      easel,
      112,
      290,
      98,
      { ...gold, color: easel.glow(112, 290, 110, '#ffe48a', '#d99a1e') },
      vein,
    )
    for (const [x, y, size] of [
      [44, 130, 34],
      [186, 142, 40],
      [36, 446, 36],
      [186, 430, 34],
      [100, 54, 24],
      [96, 540, 26],
    ] as const) {
      clover(easel, x, y, size, gold)
    }
  },

  /** Un éclat de glace taillé en facettes. */
  glacier: (easel) => {
    const tones = ['#f4fdff', '#cdf1fc', '#98d8f2', '#62b6e4', '#3a8fd0', '#2a6fb4']
    const roll = dice(23)
    const [columns, rows] = [4, 8]
    const points = Array.from({ length: columns + 1 }, (_, i) =>
      Array.from(
        { length: rows + 1 },
        (_, j) =>
          [
            (i / columns) * WIDTH + (i % columns === 0 ? 0 : (roll() - 0.5) * 46),
            (j / rows) * HEIGHT + (roll() - 0.5) * 52,
          ] as const,
      ),
    )
    const facet = (...corners: (readonly [number, number])[]) => {
      const tone = Math.floor(roll() * tones.length)
      easel.fill(poly(corners), {
        color: easel.blend(
          [...corners[0]],
          [...corners[2]],
          tones[tone],
          tones[Math.min(tone + 2, tones.length - 1)],
        ),
        rough: 0.08 + roll() * 0.2,
        metal: 0.15,
        height: 0.3 + roll() * 0.4,
      })
    }
    easel.fill(wholeFace(), { color: '#98d8f2', rough: 0.15 })
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const [a, b, c, d] = [
          points[i][j],
          points[i + 1][j],
          points[i + 1][j + 1],
          points[i][j + 1],
        ]
        facet(a, b, c)
        facet(a, c, d)
        easel.line(poly([a, b, c], true), 1.6, { color: 'rgba(255, 255, 255, 0.75)', height: 0.8 })
      }
    }
  },

  /** Des écailles de jade serties d'or. */
  dragon: (easel) => {
    easel.fill(wholeFace(), { color: '#03241d', rough: 0.4, height: 0.2 })
    const [wide, tall] = [64, 46]
    for (let row = -1; row < 15; row++) {
      for (let column = -1; column < 5; column++) {
        const x = column * wide + (row % 2 === 0 ? 0 : wide / 2)
        const y = row * tall
        const scale = new Path2D()
        scale.moveTo(x, y + 74)
        scale.bezierCurveTo(x - 4, y + 34, x + 16, y + 12, x + wide / 2, y - 8)
        scale.bezierCurveTo(x + wide - 16, y + 12, x + wide + 4, y + 34, x + wide, y + 74)
        scale.closePath()
        const golden = (row * 7 + column * 3) % 11 === 0
        easel.fill(scale, {
          color: golden
            ? easel.blend([x, y - 8], [x, y + 70], '#ffe08a', '#b97a10')
            : easel.blend([x, y - 8], [x, y + 66], '#5ff0bd', '#0f9a72', '#04513f'),
          rough: 0.2,
          metal: golden ? 1 : 0.35,
          height: 0.6,
        })
        easel.line(scale, 3.4, { color: '#eab945', ...GOLD, height: 0.95 })
        easel.line(
          poly(
            [
              [x + wide / 2, y + 8],
              [x + wide / 2, y + 34],
            ],
            false,
          ),
          3,
          { color: 'rgba(255, 255, 255, 0.35)', height: 0.8 },
        )
      }
    }
  },

  /** Une comète qui fonce vers la pointe. */
  comete: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#0a1140', '#101c66', '#060922'),
      rough: 0.25,
    })
    stars(easel, 90, 41)
    const head = [104, 392] as const
    const tail = (spread: number, end: number, color: string) => {
      const path = new Path2D()
      path.moveTo(head[0] - spread * 0.42, head[1])
      path.quadraticCurveTo(110, 240, 196 - spread * 0.4, end)
      path.quadraticCurveTo(170, 250, head[0] + spread * 0.42, head[1])
      path.closePath()
      easel.fill(path, {
        color: easel.blend([...head], [190, end], color, 'rgba(90, 140, 255, 0)'),
      })
    }
    tail(150, 20, 'rgba(74, 118, 255, 0.85)')
    tail(96, 60, 'rgba(120, 205, 255, 0.95)')
    tail(44, 120, 'rgba(255, 255, 255, 0.95)')
    const foil: Ink = { color: '#dff1ff', rough: 0.18, metal: 1, height: 0.85 }
    for (const [x, end, width] of [
      [66, 120, 3],
      [92, 60, 4],
      [122, 150, 3],
      [142, 96, 4],
    ] as const) {
      const streak = new Path2D()
      streak.moveTo(x, 372)
      streak.quadraticCurveTo(x + 8, 250, x + 74, end)
      easel.line(streak, width, foil)
    }
    easel.fill(disc(...head, 74), {
      color: easel.glow(
        ...head,
        74,
        'rgba(255,255,255,0.95)',
        'rgba(124,190,255,0.5)',
        'rgba(60,100,255,0)',
      ),
    })
    easel.fill(disc(...head, 27), { color: '#ffffff', rough: 0.1, height: 1 })
  },

  /** Un pelage de léopard doré. */
  fauve: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, 0], '#f7c05a', '#d98a25', '#a85c12'),
      rough: 0.38,
      metal: 0.55,
    })
    const roll = dice(11)
    for (let i = 0; i < 260; i++) {
      const [x, y] = [roll() * WIDTH, roll() * HEIGHT]
      easel.line(
        poly(
          [
            [x, y],
            [x + 5, y - 18],
          ],
          false,
        ),
        1.4,
        { color: roll() > 0.5 ? 'rgba(255,235,170,0.5)' : 'rgba(110,56,8,0.4)' },
      )
    }
    for (let row = 0; row < 10; row++) {
      for (let column = 0; column < 4; column++) {
        const x = column * 74 + (row % 2 === 0 ? 14 : 50) + (roll() - 0.5) * 18
        const y = row * 64 + 14 + (roll() - 0.5) * 18
        const size = 19 + roll() * 8
        easel.fill(oval(x, y, size, size * 1.12), { color: '#8a4a0e', rough: 0.5, metal: 0.4 })
        const opening = roll() * 6
        for (let k = 0; k < 3; k++) {
          const arc = new Path2D()
          arc.ellipse(x, y, size, size * 1.15, 0, opening + k * 2.1, opening + k * 2.1 + 1.35)
          easel.line(arc, 11 + roll() * 4, {
            color: '#1c0d06',
            rough: 0.7,
            metal: 0,
            height: 0.75,
          })
        }
      }
    }
  },

  /** Un film qui change de couleur avec la lumière. */
  hologramme: (easel) => {
    easel.fill(wholeFace(), { color: '#dfe3f2', rough: 0.16, metal: 1 })
    const tints = ['#ffb3e6', '#b8c6ff', '#a8f5ee', '#d9ffb8', '#ffe2a8', '#e0b8ff']
    const side = 52
    for (let row = 0; row < 14; row++) {
      for (let column = -1; column < 11; column++) {
        const up = (row + column) % 2 === 0
        const [x, y] = [(column * side) / 2, row * 45]
        easel.fill(
          poly(
            up
              ? [
                  [x, y + 45],
                  [x + side / 2, y],
                  [x + side, y + 45],
                ]
              : [
                  [x, y],
                  [x + side, y],
                  [x + side / 2, y + 45],
                ],
          ),
          {
            color: tints[(row * 2 + column * 5 + 12) % tints.length],
            rough: up ? 0.1 : 0.26,
            metal: 1,
            height: up ? 0.62 : 0.4,
          },
        )
      }
    }
    easel.fill(star(110, 290, 84, 4, 0.3), { color: '#ffffff', rough: 0.05, metal: 1, height: 1 })
  },

  /** Un velours pourpre brodé d'une couronne. */
  couronne: (easel) => {
    ground(easel, '#7a22b8', '#260642', { rough: 0.95 })
    const thread: Ink = { color: 'rgba(196, 120, 240, 0.35)', height: 0.62 }
    for (let row = 0; row < 11; row++) {
      for (let column = 0; column < 5; column++) {
        const [x, y] = [column * 62 + (row % 2) * 31, row * 60 + 10]
        easel.fill(star(x, y, 15, 4, 0.34), thread)
        easel.line(disc(x, y, 20), 2, thread)
      }
    }
    easel.fill(disc(116, 290, 116), {
      color: easel.glow(116, 290, 116, 'rgba(70,14,112,1)', 'rgba(70,14,112,0)'),
    })
    const gold: Ink = { color: '#f7cb52', ...GOLD, height: 1 }
    easel.upright(116, 290, () => {
      const shape = poly([
        [-80, 46],
        [-92, -34],
        [-46, 4],
        [0, -66],
        [46, 4],
        [92, -34],
        [80, 46],
      ])
      easel.fill(shape, { ...gold, color: easel.blend([0, -66], [0, 60], '#fff0a8', '#d8941a') })
      easel.fill(rect(-82, 50, 164, 20, 6), gold)
      for (const [x, y] of [
        [-92, -44],
        [0, -78],
        [92, -44],
      ] as const) {
        easel.fill(disc(x, y, 13), gold)
      }
      const gem = (color: string): Ink => ({ color, rough: 0.05, metal: 0, height: 0.7 })
      easel.fill(oval(0, 14, 13, 18), gem('#e0213f'))
      easel.fill(oval(-44, 24, 9, 12), gem('#2fa4ff'))
      easel.fill(oval(44, 24, 9, 12), gem('#2fa4ff'))
    })
  },

  /** Une étoile dans ses lauriers. */
  champion: (easel) => {
    ground(easel, '#2447b8', '#070d30', { rough: 0.35 })
    for (let i = 0; i < 30; i++) {
      easel.line(
        poly(
          [
            [i * 30 - 340, HEIGHT],
            [i * 30, 0],
          ],
          false,
        ),
        2,
        { color: 'rgba(140, 175, 255, 0.16)' },
      )
    }
    const gold: Ink = { color: '#f8cd55', ...GOLD, height: 0.95 }
    easel.upright(116, 290, () => {
      for (const side of [1, -1]) {
        const branch = new Path2D()
        branch.arc(0, 0, 90, Math.PI / 2, Math.PI / 2 - side * 2.45, side === 1)
        easel.line(branch, 5, gold)
        for (let i = 0; i < 9; i++) {
          const angle = Math.PI / 2 - side * (0.24 + i * 0.27)
          for (const [reach, turn] of [
            [74, 0.55],
            [107, -0.55],
          ]) {
            easel.fill(
              oval(
                Math.cos(angle) * reach,
                Math.sin(angle) * reach,
                20,
                8,
                angle - side * (Math.PI / 2 + turn),
              ),
              { ...gold, color: i % 2 === 0 ? '#ffe18a' : '#e9ae2c' },
            )
          }
        }
      }
      easel.fill(star(0, 2, 52, 5), { ...gold, color: '#fff2c4', rough: 0.12 })
    })
  },

  /** Une brume qui s'épaissit vers l'arrière ; le fond reste transparent. */
  spectre: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend(
        [0, 0],
        [0, HEIGHT],
        'rgba(214, 240, 255, 0.85)',
        'rgba(150, 205, 255, 0.5)',
        'rgba(120, 180, 255, 0.22)',
      ),
    })
    for (let i = 0; i < 9; i++) {
      const x = i * 32 - 6
      const wisp = new Path2D()
      wisp.moveTo(x, 0)
      wisp.bezierCurveTo(x + 70, 160, x - 60, 300, x + 24, 400 + (i % 3) * 60)
      easel.line(wisp, 5 + (i % 3) * 5, {
        color: `rgba(255, 255, 255, ${0.3 + (i % 3) * 0.18})`,
        height: 0.8,
      })
    }
  },

  /** Un croissant doré sur sa nappe à carreaux. */
  croissant: (easel) => {
    easel.fill(wholeFace(), { color: '#fff3dc', rough: 0.85 })
    for (let i = 0; i < 8; i++) {
      easel.fill(rect(i * 44, 0, 22, HEIGHT), { color: 'rgba(222, 104, 72, 0.42)' })
    }
    for (let j = 0; j < 14; j++) {
      easel.fill(rect(0, j * 44, WIDTH, 22), { color: 'rgba(222, 104, 72, 0.42)' })
    }
    easel.upright(118, 286, () => {
      // Le corps : des tours de pâte posés sur un arc, du plus fin au plus dodu.
      const turns = 9
      const at = (i: number) => {
        const angle = Math.PI * (1.04 + (i / (turns - 1)) * 0.92)
        const plump = Math.sin(((i + 0.55) / turns) * Math.PI)
        return { angle, x: Math.cos(angle) * 100, y: Math.sin(angle) * 84 + 52, plump }
      }
      const order = [0, 8, 1, 7, 2, 6, 3, 5, 4]
      for (const [grow, crust] of [
        [7, false],
        [0, true],
      ] as const) {
        for (const i of order) {
          const { angle, x, y, plump } = at(i)
          const [long, wide] = [12 + plump * 27 + grow, 15 + plump * 13 + grow]
          easel.fill(oval(x, y, long, wide, angle), {
            color: crust
              ? easel.blend(
                  [x + Math.cos(angle) * long, y + Math.sin(angle) * long],
                  [x - Math.cos(angle) * long, y - Math.sin(angle) * long],
                  '#a4540f',
                  '#f3a63c',
                  '#ffd98c',
                  '#c97722',
                )
              : '#6b2f08',
            rough: 0.24,
            height: crust ? 0.95 : 0.3,
          })
          if (!crust) continue
          for (const shift of [-0.4, 0.05, 0.45]) {
            const layer = new Path2D()
            layer.ellipse(x, y, long * 0.86, wide * Math.abs(shift), angle, 0, Math.PI, shift < 0)
            easel.line(layer, 2.2, { color: 'rgba(130, 60, 8, 0.55)', height: 0.7 })
          }
          easel.line(oval(x, y, long, wide, angle), 2.5, { color: '#7d3a0a', height: 0.5 })
        }
      }
    })
  },

  /** Une nébuleuse, une planète et leurs étoiles. */
  galaxie: (easel) => {
    easel.fill(wholeFace(), { color: '#150c3d', rough: 0.22 })
    for (const [x, y, radius, color] of [
      [190, 150, 210, 'rgba(236, 84, 214, 0.8)'],
      [40, 360, 220, 'rgba(54, 170, 255, 0.75)'],
      [220, 500, 180, 'rgba(142, 100, 255, 0.85)'],
      [70, 110, 120, 'rgba(255, 150, 120, 0.5)'],
    ] as const) {
      easel.fill(wholeFace(), { color: easel.glow(x, y, radius, color, 'rgba(21, 12, 61, 0)') })
    }
    stars(easel, 150, 5)
    const ring = (from: number, to: number) => {
      const path = new Path2D()
      path.ellipse(116, 290, 98, 26, -0.5, from, to)
      easel.line(path, 9, { color: '#ffe2a0', ...GOLD, height: 0.9 })
    }
    ring(Math.PI, Math.PI * 2)
    easel.fill(disc(116, 290, 54), {
      color: easel.blend([80, 240], [150, 340], '#ffd9f4', '#c66bff', '#3c1590'),
      rough: 0.3,
      metal: 0,
      height: 0.85,
    })
    ring(0, Math.PI)
  },

  /** Un chrome poli, au bord biseauté. */
  miroir: (easel) => {
    // Un horizon peint dans le chrome : le ciel, sa ligne sombre, le sol.
    const chrome = (from: number, to: number) =>
      easel.blend(
        [from, 0],
        [to, 0],
        '#ffffff',
        '#b9cdea',
        '#4d6690',
        '#121a30',
        '#e9f1ff',
        '#ffffff',
      )
    easel.fill(wholeFace(), { color: chrome(0, WIDTH), rough: 0.04, metal: 0.85 })
    const pane = poly([
      [46, 150],
      [196, 122],
      [196, 416],
      [46, 470],
    ])
    easel.fill(pane, { color: chrome(230, 20), rough: 0.02, metal: 0.85, height: 0.9 })
    easel.line(pane, 6, { color: '#f7fbff', rough: 0.05, metal: 1, height: 1 })
    easel.within(pane, () => {
      for (const [y, width] of [
        [330, 34],
        [270, 12],
      ] as const) {
        easel.line(
          poly(
            [
              [0, y + 90],
              [WIDTH, y - 90],
            ],
            false,
          ),
          width,
          { color: 'rgba(255, 255, 255, 0.75)' },
        )
      }
    })
  },
} satisfies Partial<Record<Rare, Art>>
