import type { Rare } from '@/lib/dartSkins'
import {
  type Art,
  curve,
  dice,
  disc,
  type Easel,
  HEIGHT,
  type Ink,
  mirrored,
  oval,
  poly,
  rect,
  WIDTH,
  wholeFace,
} from './easel'

/** Le cœur de l'ailette, où se pose chaque emblème. */
const [CX, CY] = [116, 284]

/** Une lame de lumière le long de la fléchette : son halo, sa couleur, son cœur blanc. */
function blade(easel: Easel, from: number, to: number, y: number, tint: string, soft: string) {
  for (const [half, alpha] of [
    [40, 0.12],
    [28, 0.2],
    [19, 0.35],
  ]) {
    easel.fill(rect(from - half * 0.4, y - half, to - from + half, half * 2, half), {
      color: `rgba(${soft}, ${alpha})`,
    })
  }
  easel.fill(rect(from, y - 12, to - from, 24, 12), { color: tint, rough: 0.2, height: 0.9 })
  easel.fill(rect(from, y - 6, to - from, 12, 6), { color: '#ffffff', rough: 0.1, height: 1 })
}

/** La poignée du sabre, bagues et bouton compris. */
function hilt(easel: Easel, x: number, y: number, button: string) {
  easel.fill(rect(x, y - 17, 116, 34, 5), {
    color: easel.blend([0, y - 17], [0, y + 17], '#f2f5fa', '#a4adba', '#525a68'),
    rough: 0.2,
    metal: 1,
    height: 1,
  })
  for (let i = 0; i < 5; i++) {
    easel.fill(rect(x + 10 + i * 13, y - 19, 7, 38, 2), {
      color: '#1b1e25',
      rough: 0.6,
      height: 0.8,
    })
  }
  easel.fill(rect(x + 100, y - 23, 20, 46, 4), {
    color: '#cfd6e0',
    rough: 0.2,
    metal: 1,
    height: 1,
  })
  easel.fill(disc(x + 87, y - 3, 6), { color: button, rough: 0.1, height: 1 })
}

export const STAR_WARS_ART = {
  /** Le sabre bleu, sur les plis d'une bure. */
  jedi: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, 0], '#6b4a30', '#4a3020', '#2c1b12'),
      rough: 0.95,
    })
    // La trame de la bure, puis ses grands plis.
    for (let i = 0; i < HEIGHT / 5; i++) {
      easel.fill(rect(0, i * 5, WIDTH, 1.6), { color: 'rgba(255, 220, 170, 0.07)', height: 0.56 })
    }
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 46
      easel.line(
        curve([
          [x, 0],
          [x + 22, 180],
          [x - 16, 400],
          [x + 8, HEIGHT],
        ]),
        13,
        { color: 'rgba(16, 8, 4, 0.4)', height: 0.3 },
      )
    }
    easel.upright(CX, CY, () => {
      easel.fill(oval(50, 0, 210, 110), {
        color: easel.glow(50, 0, 200, 'rgba(70, 160, 255, 0.6)', 'rgba(40, 110, 255, 0)'),
      })
      blade(easel, -62, 205, 0, '#3a9bff', '80, 170, 255')
      hilt(easel, -180, 0, '#e0342c')
    })
  },

  /** Le masque noir, devant une lame rouge. */
  sith: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.glow(CX, CY, 330, '#5c0a12', '#26060b', '#0a0406'),
      rough: 0.5,
    })
    easel.upright(CX, CY, () => {
      blade(easel, -260, 230, -4, '#ff2a2a', '255, 50, 40')
      const shell: Ink = {
        color: easel.blend([-90, -90], [90, 90], '#565b68', '#1c1e26', '#08090d'),
        rough: 0.12,
        height: 0.85,
      }
      // Le casque évasé, puis le visage anguleux.
      const helm = mirrored([
        [0, -98],
        [34, -92],
        [62, -66],
        [70, -20],
        [96, 58],
        [66, 74],
        [48, 40],
        [0, 40],
      ])
      easel.fill(helm, shell)
      easel.line(helm, 4, { color: '#8a90a0', rough: 0.2, metal: 1, height: 1 })
      const mask = mirrored([
        [0, -34],
        [46, -26],
        [52, 18],
        [34, 78],
        [0, 92],
      ])
      easel.fill(mask, { color: '#14161c', rough: 0.15, height: 0.95 })
      easel.line(mask, 3, { color: '#6d7382', rough: 0.2, height: 1 })
      for (const side of [-1, 1]) {
        easel.fill(
          poly([
            [side * 7, -8],
            [side * 40, -16],
            [side * 43, 8],
            [side * 18, 14],
          ]),
          { color: '#a81018', rough: 0.04, height: 0.7 },
        )
        easel.line(
          poly(
            [
              [side * 5, -14],
              [side * 46, -24],
            ],
            false,
          ),
          5,
          { color: '#3c404c', height: 1 },
        )
      }
      const grille = mirrored([
        [0, 18],
        [10, 34],
        [25, 70],
        [0, 76],
      ])
      easel.fill(grille, { color: '#3a3e49', rough: 0.3, metal: 0.8, height: 0.8 })
      easel.within(grille, () => {
        for (let i = -3; i <= 3; i++) {
          easel.fill(rect(i * 8 - 1.7, 14, 3.4, 66), { color: '#050608', height: 0.3 })
        }
      })
    })
  },

  /** Le casque d'acier à visière en T, sur des plaques forgées. */
  mandalorien: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.glow(CX, CY, 340, '#6d4a30', '#3a2618', '#1a100a'),
      rough: 0.85,
    })
    const roll = dice(57)
    // Une bandoulière de cuir, de part et d'autre du casque.
    for (const y of [92, 438]) {
      easel.fill(rect(0, y, WIDTH, 44), { color: '#8a5a34', rough: 0.7, height: 0.65 })
      for (let i = 0; i < 7; i++) {
        easel.fill(rect(6 + i * 38, y + 5, 24, 34, 5), {
          color: easel.blend([0, y], [0, y + 40], '#eef3fa', '#8893a4'),
          rough: 0.18,
          metal: 1,
          height: 0.95,
        })
      }
    }
    // Les éraflures d'une vie de chasse.
    for (let i = 0; i < 24; i++) {
      const [x, y, long] = [roll() * WIDTH, roll() * HEIGHT, 8 + roll() * 26]
      easel.line(
        poly(
          [
            [x, y],
            [x + long, y - long * 0.6],
          ],
          false,
        ),
        1.6,
        { color: 'rgba(240, 246, 255, 0.28)', height: 0.4 },
      )
    }
    easel.upright(CX, CY, () => {
      const helm = mirrored([
        [0, -104],
        [40, -98],
        [70, -72],
        [80, -30],
        [80, 30],
        [72, 84],
        [30, 96],
        [22, 78],
        [0, 78],
      ])
      easel.line(helm, 14, { color: '#1d1712', rough: 0.8, height: 0.4 })
      easel.fill(helm, {
        color: easel.blend([-80, -90], [80, 90], '#ffffff', '#b9c4d2', '#79869a', '#d5dde8'),
        rough: 0.14,
        metal: 1,
        height: 0.95,
      })
      const visor = mirrored([
        [0, -34],
        [62, -32],
        [64, -8],
        [22, 2],
        [10, 14],
        [10, 80],
        [0, 80],
      ])
      easel.fill(visor, { color: '#0a0c11', rough: 0.05, height: 0.6 })
      easel.line(visor, 4, { color: '#5b6778', rough: 0.25, metal: 1, height: 0.85 })
      easel.fill(
        poly([
          [-56, -28],
          [-20, -29],
          [-32, -15],
          [-54, -14],
        ]),
        { color: 'rgba(170, 205, 255, 0.4)' },
      )
      for (const side of [-1, 1]) {
        easel.line(
          curve([
            [side * 74, 6],
            [side * 40, 14],
            [side * 26, 40],
            [side * 26, 76],
          ]),
          4,
          { color: '#566275', rough: 0.3, height: 0.7 },
        )
      }
    })
  },

  /** Le petit droïde : panneaux bleus, chrome et œil rond. */
  droide: (easel) => {
    easel.fill(wholeFace(), { color: '#eef1f6', rough: 0.3 })
    const blue: Ink = {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#2f6be0', '#1a3f9c'),
      rough: 0.22,
      height: 0.62,
    }
    const seam: Ink = { color: '#8b94a4', rough: 0.4, height: 0.3 }
    const chrome: Ink = {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#ffffff', '#9ba6b6', '#e6ebf2'),
      rough: 0.12,
      metal: 1,
      height: 0.85,
    }
    easel.upright(CX, CY, () => {
      // Le dôme vers la pointe, le corps vers l'arrière.
      for (const [x, y, wide, tall] of [
        [-250, -100, 54, 220],
        [-184, -112, 58, 50],
        [-184, 62, 58, 60],
        [118, -112, 34, 104],
        [118, 6, 34, 118],
        [166, -112, 80, 26],
        [166, 92, 80, 30],
      ]) {
        easel.fill(rect(x, y, wide, tall, 7), blue)
        easel.line(rect(x, y, wide, tall, 7), 3, seam)
      }
      for (const x of [-118, 104]) easel.fill(rect(x, -130, 9, 270), chrome)
      easel.line(rect(-102, -106, 200, 220, 16), 3, seam)
      // L'œil, son hublot et ses voyants.
      easel.fill(rect(-78, -88, 122, 122, 16), blue)
      easel.fill(disc(-17, -27, 47), chrome)
      easel.fill(disc(-17, -27, 36), {
        color: easel.glow(-28, -40, 56, '#5a6680', '#141a28', '#05070c'),
        rough: 0.03,
        height: 0.95,
      })
      easel.fill(oval(-30, -42, 11, 7, -0.6), { color: 'rgba(255, 255, 255, 0.85)' })
      easel.fill(disc(72, -66, 13), chrome)
      easel.fill(disc(72, -66, 9), { color: '#ff3a30', rough: 0.08, height: 1 })
      for (let i = 0; i < 4; i++) {
        easel.fill(rect(-76 + i * 31, 56, 22, 13, 3), {
          color: ['#3fe0c0', '#ffd23f', '#ff6a4a', '#5fb4ff'][i],
          rough: 0.15,
          height: 0.9,
        })
      }
      for (let i = 0; i < 4; i++) {
        easel.fill(rect(-76, 80 + i * 8, 116, 4, 2), { color: '#5d6675', height: 0.25 })
      }
      for (let i = 0; i < 6; i++) {
        easel.fill(rect(166, -70 + i * 25, 72, 13, 3), i % 2 ? chrome : blue)
      }
    })
  },
} satisfies Partial<Record<Rare, Art>>
