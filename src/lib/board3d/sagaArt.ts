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

type Point = readonly [number, number]

/** Le cœur de l'ailette, où se pose chaque emblème. */
const [CX, CY] = [116, 284]

/** Une moitié de silhouette et son reflet, de haut en bas. */
const mirrored = (half: readonly Point[]) =>
  poly([...half, ...[...half].reverse().map(([x, y]) => [-x, y] as const)])

/** Une ligne souple qui passe par ces points. */
function curve(points: readonly Point[]) {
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

/** Une écharpe tricotée : de larges bandes, et les mailles en relief. */
function scarf(easel: Easel, main: string, band: string) {
  easel.fill(wholeFace(), { color: main, rough: 0.9 })
  for (const y of [34, 88, 470, 524]) {
    easel.fill(rect(0, y, WIDTH, 30), { color: band, rough: 0.85 })
  }
  for (let row = 0; row < HEIGHT / 10; row++) {
    for (let column = 0; column < WIDTH / 12; column++) {
      const [x, y] = [column * 12, row * 10]
      easel.line(
        poly(
          [
            [x + 1, y],
            [x + 6, y + 6],
            [x + 11, y],
          ],
          false,
        ),
        2,
        { color: 'rgba(0, 0, 0, 0.2)', height: 0.36 },
      )
    }
  }
}

/** L'écu d'une maison, bordé de métal. */
function crest(easel: Easel, field: [string, string], metal: string, emblem: () => void) {
  easel.upright(CX, CY, () => {
    const shield = new Path2D()
    shield.moveTo(-92, -98)
    shield.quadraticCurveTo(0, -84, 92, -98)
    shield.lineTo(92, 6)
    shield.bezierCurveTo(90, 62, 44, 92, 0, 112)
    shield.bezierCurveTo(-44, 92, -90, 62, -92, 6)
    shield.closePath()
    easel.fill(shield, {
      color: easel.blend([0, -98], [0, 112], ...field),
      rough: 0.3,
      height: 0.75,
    })
    easel.line(shield, 10, { color: metal, rough: 0.22, metal: 1, height: 1 })
    emblem()
  })
}

export const SAGA_ART = {
  /** Le faucon des Atréides, en bronze sur la pierre verte de Caladan. */
  atreides: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.glow(CX, CY, 360, '#3f6b57', '#1b3a30', '#0a1714'),
      rough: 0.6,
    })
    // La pluie de Caladan ruisselle sur la pierre.
    const roll = dice(23)
    for (let i = 0; i < 130; i++) {
      const [x, y, long] = [roll() * WIDTH, roll() * HEIGHT, 12 + roll() * 46]
      easel.fill(rect(x, y, 1.6, long, 1), {
        color: `rgba(200, 235, 220, ${0.08 + roll() * 0.18})`,
        rough: 0.15,
        height: 0.6,
      })
    }
    const bronze: Ink = {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#ffe0a0', '#cf9a4c', '#8d5a24'),
      rough: 0.25,
      metal: 1,
      height: 1,
    }
    easel.line(disc(CX, CY, 118), 5, bronze)
    easel.upright(CX, CY + 2, () => {
      // Les ailes dressées, chaque rémige taillée en pointe.
      easel.fill(
        mirrored([
          [0, -24],
          [16, -30],
          [44, -52],
          [84, -86],
          [80, -56],
          [94, -58],
          [76, -26],
          [88, -24],
          [62, 2],
          [70, 8],
          [40, 22],
          [18, 24],
          [16, 44],
          [32, 88],
          [9, 74],
          [0, 94],
        ]),
        bronze,
      )
      for (const side of [-1, 1]) {
        for (const [x, y] of [
          [66, -58],
          [60, -28],
          [46, 0],
        ]) {
          easel.line(
            poly(
              [
                [side * 14, 6],
                [side * x, y],
              ],
              false,
            ),
            3,
            { color: '#5a3512', rough: 0.4, height: 0.6 },
          )
        }
      }
      easel.fill(
        poly([
          [-12, -22],
          [-13, -46],
          [0, -58],
          [14, -52],
          [32, -36],
          [13, -36],
          [12, -22],
        ]),
        bronze,
      )
      easel.fill(disc(6, -45, 3.6), { color: '#b3202c', rough: 0.1, height: 0.6 })
    })
  },

  /** L'œil bleu des Fremen, dans le sable ; sa pupille est la gueule du ver. */
  fremen: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#f3cd8a', '#d9954a', '#a85a22'),
      rough: 0.95,
    })
    // Les rides que le vent laisse sur la dune.
    for (let i = -4; i < 44; i++) {
      const ripple = new Path2D()
      for (let x = 0; x <= WIDTH; x += 8) {
        ripple.lineTo(x, i * 15 + Math.sin(x / 38 + i * 0.35) * 11 + x * 0.16)
      }
      easel.line(ripple, 5, { color: 'rgba(120, 58, 18, 0.34)', height: 0.36 })
    }
    easel.upright(CX, CY, () => {
      const lids = new Path2D()
      lids.moveTo(-164, 10)
      lids.quadraticCurveTo(-10, -128, 164, -6)
      lids.quadraticCurveTo(20, 122, -164, 10)
      lids.closePath()
      easel.line(lids, 20, { color: '#4a210c', rough: 0.7, height: 0.85 })
      easel.fill(lids, {
        color: easel.glow(0, 0, 160, '#4fc3ff', '#1c6fd6', '#0a2c78'),
        rough: 0.08,
        height: 0.6,
      })
      easel.within(lids, () => {
        easel.fill(disc(0, 0, 62), {
          color: easel.glow(0, 0, 62, '#dff8ff', '#36b4ff', '#0d47ad'),
          rough: 0.05,
        })
        easel.line(disc(0, 0, 62), 5, { color: '#062060', height: 0.7 })
        easel.fill(disc(0, 0, 34), { color: '#070b1c', rough: 0.3, height: 0.2 })
        // Des dents en cristal, rang après rang.
        for (const [from, to, count] of [
          [36, 17, 22],
          [22, 8, 14],
        ]) {
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2
            const [a, b] = [angle - 0.1, angle + 0.1]
            easel.fill(
              poly([
                [Math.cos(a) * from, Math.sin(a) * from],
                [Math.cos(angle) * to, Math.sin(angle) * to],
                [Math.cos(b) * from, Math.sin(b) * from],
              ]),
              { color: '#ffe9c0', rough: 0.2, height: 0.95 },
            )
          }
        }
        easel.fill(oval(-34, -36, 15, 9, -0.5), { color: 'rgba(255, 255, 255, 0.9)' })
      })
    })
  },

  /** La souris du désert devant la lune, en majesté : le nom de l'Empereur. */
  muaddib: (easel) => {
    easel.fill(wholeFace(), { color: '#0d0b10', rough: 0.35 })
    const gold: Ink = {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#fff0b8', '#eab347', '#a86a16'),
      rough: 0.2,
      metal: 1,
      height: 0.9,
    }
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2
      const reach = i % 2 ? 190 : 420
      const half = i % 2 ? 0.02 : 0.034
      easel.fill(
        poly([
          [CX + Math.cos(angle - half) * 118, CY + Math.sin(angle - half) * 118],
          [CX + Math.cos(angle) * reach, CY + Math.sin(angle) * reach],
          [CX + Math.cos(angle + half) * 118, CY + Math.sin(angle + half) * 118],
        ]),
        gold,
      )
    }
    easel.fill(disc(CX, CY, 104), {
      color: easel.glow(CX - 24, CY + 20, 124, '#fff6d2', '#f0bf58', '#b87720'),
      rough: 0.3,
      metal: 0.7,
      height: 0.8,
    })
    easel.line(disc(CX, CY, 104), 6, gold)
    for (const [x, y, size] of [
      [70, 238, 13],
      [168, 236, 9],
      [58, 316, 8],
    ]) {
      easel.fill(disc(x, y, size), { color: 'rgba(130, 78, 16, 0.4)', height: 0.6 })
    }
    easel.upright(CX, CY, () => {
      const ink: Ink = { color: '#0d0b10', rough: 0.4, metal: 0, height: 1 }
      // La longue queue, le corps ramassé, puis les grandes oreilles.
      easel.line(
        curve([
          [-20, 52],
          [-70, 66],
          [-84, 14],
          [-62, -34],
          [-40, -46],
        ]),
        6,
        ink,
      )
      easel.fill(oval(-40, -48, 13, 7, -0.5), ink)
      easel.fill(oval(-4, 26, 34, 40, 0.35), ink)
      easel.fill(oval(28, -18, 28, 20, 0.25), ink)
      easel.fill(oval(4, -56, 12, 30, -0.32), ink)
      easel.fill(oval(30, -58, 11, 29, 0.12), ink)
      easel.line(
        curve([
          [-14, 44],
          [22, 56],
          [-4, 72],
          [38, 74],
        ]),
        11,
        ink,
      )
      easel.line(
        curve([
          [18, 14],
          [38, 22],
          [44, 12],
        ]),
        6,
        ink,
      )
      easel.fill(disc(36, -22, 4.4), { color: '#4fc3ff', rough: 0.05, height: 1 })
    })
  },

  /** Le lion et sa crinière. */
  gryffondor: (easel) => {
    scarf(easel, '#8a1420', '#eeb52e')
    crest(easel, ['#c4202c', '#6d0a14'], '#f5c451', () => {
      const gold: Ink = { color: '#f7bf3e', rough: 0.25, metal: 0.8, height: 0.95 }
      easel.fill(star(0, -2, 82, 18, 0.74), { ...gold, color: '#c9791a' })
      easel.fill(star(0, -2, 64, 14, 0.78), gold)
      for (const side of [-1, 1]) easel.fill(disc(side * 32, -38, 13), gold)
      easel.fill(
        mirrored([
          [0, -42],
          [30, -34],
          [36, -4],
          [24, 24],
          [14, 44],
          [0, 48],
        ]),
        { ...gold, color: '#ffe08a', height: 1 },
      )
      const dark: Ink = { color: '#4a0a10', rough: 0.3, height: 0.7 }
      for (const side of [-1, 1]) {
        easel.fill(
          poly([
            [side * 8, -8],
            [side * 27, -17],
            [side * 22, -3],
          ]),
          dark,
        )
        easel.line(
          curve([
            [0, 26],
            [side * 8, 36],
            [side * 18, 28],
          ]),
          4,
          dark,
        )
      }
      easel.fill(
        mirrored([
          [0, 12],
          [12, 12],
          [0, 26],
        ]),
        dark,
      )
    })
  },

  /** Le serpent d'argent, dressé en S. */
  serpentard: (easel) => {
    scarf(easel, '#0c4a2e', '#c3ccd4')
    crest(easel, ['#15804c', '#063320'], '#dfe6ee', () => {
      const body: Point[] = [
        [-44, 46],
        [2, 76],
        [62, 46],
        [34, 10],
        [-48, 4],
        [-52, -52],
        [4, -58],
        [30, -50],
      ]
      easel.line(curve(body), 30, { color: '#04200f', height: 0.7 })
      easel.line(curve(body), 21, { color: '#d5dee8', rough: 0.18, metal: 1, height: 1 })
      easel.line(curve(body), 4, { color: '#7f8d9c', rough: 0.3, height: 0.7 })
      easel.fill(
        poly([
          [14, -72],
          [44, -74],
          [76, -50],
          [46, -34],
          [16, -38],
        ]),
        { color: '#eef4fa', rough: 0.15, metal: 0.9, height: 1 },
      )
      easel.fill(disc(46, -58, 5), { color: '#0fae5a', rough: 0.05 })
      for (const y of [-42, -30]) {
        easel.line(
          poly(
            [
              [72, -46],
              [86, y],
            ],
            false,
          ),
          3,
          { color: '#e23a3a', height: 0.9 },
        )
      }
    })
  },

  /** L'aigle de bronze, ailes levées. */
  serdaigle: (easel) => {
    scarf(easel, '#142a66', '#b9803f')
    crest(easel, ['#2c56c0', '#0c1c50'], '#d99a55', () => {
      const bronze: Ink = {
        color: easel.blend([0, -80], [0, 80], '#ffd9a0', '#c98342'),
        rough: 0.25,
        metal: 0.9,
        height: 1,
      }
      // Les ailes ouvertes, dont les pennes retombent.
      const wings = mirrored([
        [0, -22],
        [18, -34],
        [48, -62],
        [72, -52],
        [80, -14],
        [78, 34],
        [66, 12],
        [62, 44],
        [50, 16],
        [44, 46],
        [34, 16],
        [27, 38],
        [16, 18],
        [14, 48],
        [26, 78],
        [9, 72],
        [0, 86],
      ])
      easel.fill(wings, bronze)
      easel.line(wings, 3, { color: '#5c3410', rough: 0.4, height: 0.7 })
      for (const side of [-1, 1]) {
        easel.line(
          curve([
            [side * 16, -12],
            [side * 44, -34],
            [side * 68, -14],
          ]),
          4,
          { color: '#6e4016', height: 0.6 },
        )
      }
      // La tête blanche, de profil, et son bec crochu.
      easel.fill(
        poly([
          [-15, -14],
          [-15, -42],
          [-2, -56],
          [15, -52],
          [17, -34],
          [13, -14],
          [5, -20],
          [0, -10],
          [-6, -20],
        ]),
        { color: '#fff3dc', rough: 0.35, height: 1 },
      )
      easel.fill(
        poly([
          [13, -52],
          [34, -44],
          [35, -26],
          [26, -34],
          [15, -34],
        ]),
        { color: '#ffb52e', rough: 0.2, height: 1 },
      )
      easel.fill(disc(6, -43, 3.6), { color: '#0c1c50' })
    })
  },

  /** Le blaireau, de face, rayures comprises. */
  poufsouffle: (easel) => {
    scarf(easel, '#e2a712', '#1d1916')
    crest(easel, ['#ffcf3c', '#d18c0a'], '#2a2320', () => {
      const black: Ink = { color: '#1d1916', rough: 0.45, height: 0.95 }
      const white: Ink = { color: '#fbf6ea', rough: 0.4, height: 1 }
      for (const side of [-1, 1]) {
        easel.fill(disc(side * 47, -44, 17), black)
        easel.fill(disc(side * 47, -44, 8), white)
      }
      easel.fill(
        mirrored([
          [0, -66],
          [40, -58],
          [60, -20],
          [46, 24],
          [20, 64],
          [0, 74],
        ]),
        white,
      )
      for (const side of [-1, 1]) {
        easel.fill(
          poly([
            [side * 14, -65],
            [side * 38, -58],
            [side * 43, -8],
            [side * 20, 46],
            [side * 10, 30],
          ]),
          black,
        )
        easel.fill(disc(side * 28, -10, 6.5), { ...white, rough: 0.05 })
        easel.fill(disc(side * 28, -10, 3.4), { color: '#5a2c08' })
      }
      easel.fill(oval(0, 60, 15, 11), black)
      easel.fill(oval(-4, 56, 4, 2.4), { color: 'rgba(255, 255, 255, 0.7)' })
    })
  },
} satisfies Partial<Record<Rare, Art>>
