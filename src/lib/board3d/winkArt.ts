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

/** Une matière minérale : du gravier sur un fond uni. */
function gravel(easel: Easel, base: string, grains: string[], count: number, seed: number) {
  easel.fill(wholeFace(), { color: base, rough: 0.95 })
  const roll = dice(seed)
  for (let i = 0; i < count; i++) {
    easel.fill(disc(roll() * WIDTH, roll() * HEIGHT, 1 + roll() * 3), {
      color: grains[Math.floor(roll() * grains.length)],
      height: 0.35 + roll() * 0.4,
    })
  }
}

const SERIF = 'italic 600 $ Georgia, "DejaVu Serif", serif'

export const WINK_ART = {
  /** Une page raturée et son cachet de cire. */
  manuscrit: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#f7e8c2', '#ead09a', '#cfa868'),
      rough: 0.9,
    })
    const roll = dice(3)
    for (let i = 0; i < 14; i++) {
      const [x, y, size] = [roll() * WIDTH, roll() * HEIGHT, 20 + roll() * 50]
      easel.fill(disc(x, y, size), {
        color: easel.glow(x, y, size, 'rgba(150, 100, 40, 0.22)', 'rgba(150, 100, 40, 0)'),
      })
    }
    const ink: Ink = { color: '#2a1a3e', height: 0.42 }
    easel.upright(124, 296, () => {
      easel.write('Chapitre 4', -10, -52, 38, ink, SERIF)
      easel.write('La cible bougea', -4, -12, 30, ink, SERIF)
      const strike = new Path2D()
      strike.moveTo(-108, -8)
      strike.bezierCurveTo(-50, -22, 40, 0, 104, -16)
      easel.line(strike, 5, { color: '#b3202c', height: 0.4 })
      easel.write('dans le mille !', -10, 26, 34, { ...ink, color: '#b3202c' }, SERIF)
    })
    const wax: Ink = { color: '#a81523', rough: 0.25, height: 0.95 }
    const [x, y] = [128, 142]
    for (let i = 0; i < 9; i++) {
      easel.fill(disc(x + Math.cos(i * 0.7) * 20, y + Math.sin(i * 0.7) * 20, 15), wax)
    }
    easel.fill(disc(x, y, 22), { color: '#7d0c18', rough: 0.3, height: 0.6 })
    easel.fill(star(x, y, 16, 6, 0.5), { color: '#d23344', rough: 0.25, height: 0.95 })
  },

  /** Des questions, et une dernière pour la route. */
  question: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#17c3ba', '#0b7f94'),
      rough: 0.4,
    })
    const roll = dice(19)
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 3; column++) {
        const x = column * 96 + (row % 2) * 48 + 8
        easel.upright(
          x,
          row * 80 + 26,
          () => {
            easel.write('?', 0, 0, 54 + roll() * 28, {
              color: roll() > 0.5 ? 'rgba(4, 62, 82, 0.55)' : 'rgba(196, 255, 246, 0.6)',
            })
          },
          (roll() - 0.5) * 1.3,
        )
      }
    }
    easel.fill(disc(120, 292, 88), { color: '#ff7a3d', rough: 0.25, height: 0.8 })
    easel.line(disc(120, 292, 88), 8, { color: '#fff3d8', height: 0.9 })
    easel.upright(120, 292, () => {
      easel.write('?', 0, 8, 168, { color: '#fff3d8', rough: 0.25, height: 1 })
    })
  },

  /** Le formulaire de réclamation, déjà tamponné. */
  reclamation: (easel) => {
    easel.fill(wholeFace(), { color: '#f6f3ea', rough: 0.85 })
    // Les lignes du formulaire courent jusqu'au bord ; le texte reste au cœur de l'ailette.
    for (let i = 0; i < 9; i++) {
      easel.fill(rect(i * 30 + 10, 0, 2.5, HEIGHT), { color: '#b9c3dd' })
    }
    const print: Ink = { color: '#22315f', height: 0.45 }
    easel.upright(120, 286, () => {
      easel.fill(rect(-126, -76, 252, 48, 6), { color: '#2b4fb5', height: 0.6 })
      easel.write('RÉCLAMATION', 0, -50, 45, { color: '#ffffff' })
      easel.write('N° 1284', -52, 0, 40, print)
      easel.write('La cible a bougé.', 0, 44, 27, print, SERIF)
    })
    const stamp: Ink = { color: 'rgba(211, 32, 42, 0.92)', rough: 0.5, height: 0.35 }
    easel.upright(
      132,
      208,
      () => {
        easel.line(rect(-62, -24, 124, 48, 7), 6, stamp)
        easel.write('REJETÉ', 0, 3, 42, stamp)
      },
      -0.22,
    )
  },

  /** La peau d'un T-Rex, et son œil. */
  trex: (easel) => {
    easel.fill(wholeFace(), { color: '#1d3a12', rough: 0.6, height: 0.1 })
    const roll = dice(31)
    for (let row = 0; row < 34; row++) {
      for (let column = 0; column < 14; column++) {
        const x = column * 20 + (row % 2) * 10 + (roll() - 0.5) * 6
        const y = row * 18.5 + (roll() - 0.5) * 6
        // Des rayures sombres qui descendent du bord.
        const stripe = Math.sin(y / 34 + Math.sin(x / 60)) > 0.45 && x > 70 + roll() * 40
        const greens = stripe
          ? ['#2f5a16', '#26490f']
          : ['#8fce3f', '#7dbb34', '#a5dc56', '#6aa52a']
        easel.fill(oval(x, y, 10.5, 9.5), {
          color: greens[Math.floor(roll() * greens.length)],
          rough: 0.42,
          height: 0.75,
        })
        easel.fill(oval(x - 3, y - 3, 3.5, 2.5), { color: 'rgba(240, 255, 200, 0.4)' })
      }
    }
    const lid = oval(116, 286, 72, 62)
    easel.fill(lid, { color: '#1b3310', rough: 0.5, height: 0.9 })
    easel.line(lid, 9, { color: '#5c8f28', height: 1 })
    easel.fill(oval(116, 288, 55, 46), {
      color: easel.glow(116, 288, 56, '#fff27a', '#ffb21f', '#c24a08'),
      rough: 0.06,
      height: 0.8,
    })
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      easel.line(
        poly(
          [
            [116 + Math.cos(angle) * 20, 288 + Math.sin(angle) * 18],
            [116 + Math.cos(angle) * 48, 288 + Math.sin(angle) * 40],
          ],
          false,
        ),
        2,
        { color: 'rgba(130, 50, 4, 0.5)' },
      )
    }
    easel.fill(oval(116, 288, 9, 40), { color: '#0c0a06', rough: 0.05 })
    easel.fill(disc(98, 268, 9), { color: 'rgba(255, 255, 255, 0.9)' })
  },

  /** Un granit qui a fini par céder. */
  colosse: (easel) => {
    gravel(easel, '#8f949f', ['#c9ced8', '#5f646f', '#e8ebf1', '#3f434c', '#a79c94'], 1500, 13)
    const crack = (points: (readonly [number, number])[], width: number) => {
      const path = poly(points, false)
      easel.line(path, width + 6, { color: 'rgba(235, 240, 250, 0.55)', height: 0.85 })
      easel.line(path, width, { color: '#14161b', height: 0 })
    }
    crack(
      [
        [0, 330],
        [44, 300],
        [70, 318],
        [118, 262],
        [150, 276],
        [204, 214],
        [256, 220],
      ],
      13,
    )
    crack(
      [
        [118, 262],
        [104, 206],
        [132, 160],
        [112, 96],
        [140, 0],
      ],
      8,
    )
    crack(
      [
        [70, 318],
        [92, 376],
        [74, 430],
        [120, 500],
        [104, 608],
      ],
      8,
    )
    crack(
      [
        [150, 276],
        [182, 330],
        [174, 390],
        [230, 440],
      ],
      6,
    )
  },

  /** Un pied-de-poule tissé, galonné d'or rose. */
  couture: (easel) => {
    // Le vrai tissage : quatre fils clairs, quatre fils noirs, en sergé.
    const thread = 9
    easel.fill(wholeFace(), { color: '#f6efe6', rough: 0.9 })
    for (let i = 0; i < WIDTH / thread; i++) {
      for (let j = 0; j < HEIGHT / thread; j++) {
        const dark = (i + j) % 4 < 2 ? i % 8 < 4 : j % 8 < 4
        if (!dark) continue
        easel.fill(rect(i * thread, j * thread, thread + 0.6, thread + 0.6), {
          color: '#17151a',
          rough: 0.85,
          height: 0.6,
        })
      }
    }
    const rose: Ink = { color: '#f0b09a', rough: 0.22, metal: 1, height: 0.95 }
    easel.fill(rect(0, 262, WIDTH, 62), { color: '#17151a', rough: 0.35, height: 0.7 })
    easel.fill(rect(0, 256, WIDTH, 8), rose)
    easel.fill(rect(0, 322, WIDTH, 8), rose)
    for (let i = 0; i < 4; i++) {
      easel.fill(star(38 + i * 60, 293, 17, 4, 0.36), rose)
    }
  },

  /** Le bitume, la ligne blanche et le vibreur au bord. */
  vibreur: (easel) => {
    gravel(easel, '#2a2c32', ['#474a53', '#1a1b1f', '#5c606b'], 900, 29)
    for (const x of [44, 82]) {
      const tyre = new Path2D()
      tyre.moveTo(x - 20, HEIGHT)
      tyre.bezierCurveTo(x + 6, 420, x + 10, 220, x + 74, -10)
      easel.line(tyre, 17, { color: 'rgba(6, 6, 8, 0.75)', rough: 0.6, height: 0.42 })
    }
    easel.fill(rect(146, 0, 11, HEIGHT), { color: '#f4f5f8', rough: 0.5, height: 0.6 })
    for (let i = 0; i < 9; i++) {
      const y = i * 72 - 20
      easel.fill(
        poly([
          [164, y + 16],
          [WIDTH, y],
          [WIDTH, y + 72],
          [164, y + 88],
        ]),
        { color: i % 2 === 0 ? '#e3231f' : '#fafbff', rough: 0.28, height: 0.95 },
      )
    }
  },

  /** Le tapis, les barres chromées et la balle. */
  babyfoot: (easel) => {
    for (let i = 0; i < 8; i++) {
      easel.fill(rect(0, i * 76, WIDTH, 77), {
        color: i % 2 === 0 ? '#1f9a54' : '#178246',
        rough: 0.85,
      })
    }
    const chalk: Ink = { color: '#f2fff6', height: 0.55 }
    easel.line(rect(-20, 84, 250, 440), 6, chalk)
    easel.fill(rect(0, 301, 232, 6), chalk)
    easel.line(disc(0, 304, 78), 6, chalk)
    const steel = { rough: 0.12, metal: 1, height: 1 } as const
    for (const [y, color, places] of [
      [176, '#e2302a', [62, 168]],
      [360, '#2c62e8', [112, 206]],
      [462, '#e2302a', [62, 160]],
    ] as const) {
      easel.fill(rect(0, y + 8, WIDTH, 14), { color: 'rgba(0, 30, 12, 0.4)' })
      easel.fill(rect(0, y - 7, WIDTH, 14), {
        color: easel.blend([0, y - 7], [0, y + 7], '#ffffff', '#aab3c2', '#6d7687'),
        ...steel,
      })
      for (const x of places) {
        easel.fill(rect(x - 17, y - 26, 34, 52, 9), { color, rough: 0.2, metal: 0, height: 1 })
        easel.fill(disc(x, y, 12), { color: '#ffdcb8', rough: 0.3, height: 1 })
      }
    }
    easel.fill(disc(112, 262, 19), {
      color: easel.glow(106, 256, 24, '#ffffff', '#c9cfda'),
      rough: 0.2,
      height: 1,
    })
  },

  /** Un cuir grainé, ses bandes et ses lacets. */
  touchdown: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, 0], '#b5622e', '#8e4420', '#5f2a12'),
      rough: 0.6,
    })
    for (let row = 0; row < 62; row++) {
      for (let column = 0; column < 27; column++) {
        easel.fill(disc(column * 10 + (row % 2) * 5, row * 10, 3.2), {
          color: 'rgba(60, 22, 6, 0.3)',
          height: 0.72,
        })
      }
    }
    const white: Ink = { color: '#fbf8f0', rough: 0.45, height: 0.75 }
    for (const y of [104, 474]) easel.fill(rect(0, y, WIDTH, 32), white)
    easel.line(
      poly(
        [
          [150, 0],
          [150, HEIGHT],
        ],
        false,
      ),
      4,
      { color: '#3d1807', height: 0.05 },
    )
    // Les lacets sont à cheval sur l'axe : les deux ailettes en font un tout.
    easel.fill(rect(34, 176, 13, 260, 6), { ...white, height: 1 })
    for (let i = 0; i < 6; i++) {
      easel.fill(rect(-10, 192 + i * 42, 98, 17, 8), { ...white, height: 1 })
    }
  },

  /** Le maillot à pois et sa chaîne. */
  aspiration: (easel) => {
    easel.fill(wholeFace(), { color: '#fbf9f4', rough: 0.7 })
    for (let row = 0; row < 10; row++) {
      for (let column = 0; column < 4; column++) {
        easel.fill(disc(column * 84 + (row % 2) * 42 + 36, row * 66 + 6, 25), {
          color: '#e2202b',
          rough: 0.6,
          height: 0.56,
        })
      }
    }
    // Une maille de sport, à peine visible.
    for (let i = 0; i < HEIGHT / 8; i++) {
      easel.fill(rect(0, i * 8, WIDTH, 2), { color: 'rgba(40, 20, 30, 0.07)', height: 0.46 })
    }
    easel.fill(rect(26, 0, 44, HEIGHT), { color: '#17181d', rough: 0.4, height: 0.6 })
    for (let i = -1; i < 16; i++) {
      const y = i * 42
      const plate = i % 2 === 0 ? '#e6eaf2' : '#98a1b1'
      easel.fill(rect(i % 2 === 0 ? 36 : 40, y, i % 2 === 0 ? 24 : 16, 52, 11), {
        color: plate,
        rough: 0.2,
        metal: 1,
        height: i % 2 === 0 ? 1 : 0.8,
      })
      easel.fill(disc(48, y + 47, 5), { color: '#2b2f38', rough: 0.4, metal: 1, height: 0.6 })
    }
  },

  /** Un titre de transport, contrôlé trois fois. */
  ticket: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#fbefcb', '#f0d79c'),
      rough: 0.8,
    })
    // Un guilloché de billet, pour décourager les faussaires.
    for (let i = 0; i < 16; i++) {
      const wave = new Path2D()
      for (let y = 0; y <= HEIGHT; y += 8) {
        wave.lineTo(i * 18 + Math.sin(y / 26 + i * 0.9) * 13, y)
      }
      easel.line(wave, 2, { color: 'rgba(14, 143, 126, 0.3)' })
    }
    const print: Ink = { color: '#3a2c18', height: 0.45 }
    easel.upright(118, 284, () => {
      easel.fill(rect(-128, -74, 256, 52, 6), { color: '#0e8f7e', height: 0.6 })
      easel.write('TICKET', 0, -45, 52, { color: '#fff8e2' })
      easel.write('1 TRAJET', -44, 10, 46, print)
      easel.write('N° 000180', -44, 50, 30, { ...print, color: '#c62a2a' })
      const roll = dice(17)
      for (let x = 46; x < 122; ) {
        const width = 2 + Math.floor(roll() * 3) * 2
        easel.fill(rect(x, -10, width, 74), print)
        x += width + 3 + Math.floor(roll() * 2) * 2
      }
    })
    // Les trous de la pince, avec leur bord relevé.
    for (const [x, y] of [
      [70, 462],
      [128, 446],
      [208, 296],
    ] as const) {
      easel.fill(disc(x, y, 16), { color: '#c9a861', height: 0.8 })
      easel.fill(disc(x, y, 12), { color: '#0c1024', rough: 0.9, height: 0 })
    }
  },

  /** Un tentacule et ses ventouses. */
  tentacules: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#12305e', '#1a0b46', '#0a0424'),
      rough: 0.35,
    })
    const roll = dice(9)
    for (let i = 0; i < 24; i++) {
      easel.line(disc(roll() * WIDTH, roll() * HEIGHT, 3 + roll() * 9), 2, {
        color: 'rgba(130, 210, 255, 0.45)',
        height: 0.7,
      })
    }
    const arm = (bend: number, base: number, thick: number, length: number, light: string) => {
      const at = (t: number) => {
        const curl = t ** 2.4 * 4.4
        return [
          base + Math.sin(t * 3.6 + bend) * 52 + Math.sin(curl) * 34 * t,
          620 - t * length + (1 - Math.cos(curl)) * 26 * t,
          thick * (1 - t) ** 0.8 + 5,
        ] as const
      }
      const steps = 90
      for (const [grow, color, height] of [
        [6, '#1c0738', 0.3],
        [0, light, 0.85],
      ] as const) {
        for (let i = 0; i <= steps; i++) {
          const [x, y, radius] = at(i / steps)
          easel.fill(disc(x, y, radius + grow), { color, rough: 0.16, height })
        }
      }
      for (let i = 0; i <= steps; i++) {
        const [x, y, radius] = at(i / steps)
        easel.fill(disc(x + radius * 0.5, y, radius * 0.42), { color: 'rgba(48, 8, 96, 0.13)' })
      }
      for (let i = 0; i < 15; i++) {
        const [x, y, radius] = at(i / 16)
        easel.fill(oval(x - radius * 0.42, y, radius * 0.36, radius * 0.3), {
          color: '#ffc2ea',
          height: 1,
        })
        easel.fill(oval(x - radius * 0.42, y, radius * 0.17, radius * 0.14), {
          color: '#a23a8e',
          height: 0.5,
        })
      }
    }
    arm(2.6, 210, 40, 420, '#6a2fb8')
    arm(0, 84, 60, 560, '#a457ea')
  },

  /** Rayures tennis, cravate club et bouton doré. */
  costume: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, 0], '#22336f', '#141e45'),
      rough: 0.9,
    })
    easel.upright(118, 290, () => {
      for (let i = -16; i < 17; i++) {
        easel.fill(rect(i * 19, -130, 2, 280), { color: 'rgba(190, 205, 255, 0.45)' })
      }
      // Le plastron, puis la cravate, puis les revers par-dessus.
      const shirt = poly([
        [-66, -140],
        [66, -140],
        [0, 72],
      ])
      easel.fill(shirt, { color: '#fbfcff', rough: 0.7, height: 0.55 })
      const tie = poly([
        [-17, -96],
        [17, -96],
        [11, -66],
        [25, 24],
        [0, 62],
        [-25, 24],
        [-11, -66],
      ])
      easel.fill(tie, { color: '#b0172f', rough: 0.35, height: 0.8 })
      easel.within(tie, () => {
        for (let i = 0; i < 8; i++) {
          const stripe = (y: number) =>
            poly(
              [
                [-40, y],
                [40, y - 44],
              ],
              false,
            )
          easel.line(stripe(i * 28 - 72), 8, { color: '#f4c84f', rough: 0.35 })
        }
      })
      easel.line(
        poly(
          [
            [-11, -66],
            [11, -66],
          ],
          false,
        ),
        4,
        { color: '#5d0817', height: 0.4 },
      )
      for (const side of [-1, 1]) {
        const lapel = poly([
          [side * 58, -140],
          [0, 78],
          [side * 78, -8],
          [side * 62, -30],
          [side * 104, -46],
          [side * 88, -140],
        ])
        easel.fill(lapel, { color: '#304690', rough: 0.75, height: 0.95 })
        easel.line(lapel, 3.5, { color: '#0b1330', height: 0.5 })
      }
      const brass: Ink = { color: '#f8ce58', rough: 0.2, metal: 1, height: 1 }
      easel.fill(disc(0, 92, 11), brass)
      easel.fill(
        poly([
          [98, -2],
          [106, -30],
          [118, -12],
          [130, -32],
          [138, -2],
        ]),
        { color: '#fbfcff', rough: 0.7, height: 0.9 },
      )
      easel.fill(rect(94, -3, 48, 6), { color: '#0b1330', height: 0.7 })
    })
  },

  /** Une colère de bande dessinée. */
  injuste: (easel) => {
    easel.fill(wholeFace(), { color: '#d61f26', rough: 0.35 })
    for (let i = 0; i < 18; i++) {
      const [from, to] = [(i / 18) * Math.PI * 2, ((i + 0.5) / 18) * Math.PI * 2]
      easel.fill(
        poly([
          [116, 290],
          [116 + Math.cos(from) * 520, 290 + Math.sin(from) * 520],
          [116 + Math.cos(to) * 520, 290 + Math.sin(to) * 520],
        ]),
        { color: '#ff6a2e' },
      )
    }
    for (let row = 0; row < 48; row++) {
      for (let column = 0; column < 20; column++) {
        const [x, y] = [column * 14 + (row % 2) * 7, row * 13]
        const far = Math.hypot(x - 116, y - 290)
        if (far > 150) {
          easel.fill(disc(x, y, Math.min(5.5, (far - 140) / 34)), { color: 'rgba(92, 4, 20, 0.6)' })
        }
      }
    }
    const burst = star(116, 290, 128, 11, 0.68)
    easel.fill(burst, { color: '#ffe14a', rough: 0.25, height: 0.85 })
    easel.line(burst, 10, { color: '#170509', rough: 0.4, height: 1 })
    easel.upright(
      116,
      290,
      () => {
        const ink: Ink = { color: '#170509', rough: 0.3, height: 1 }
        for (const x of [-34, 4, 42]) {
          easel.fill(
            poly([
              [x - 13, -58],
              [x + 15, -58],
              [x + 6, 22],
              [x - 5, 22],
            ]),
            { ...ink, color: x === 4 ? '#d61f26' : '#170509' },
          )
          easel.fill(disc(x, 44, 12), { ...ink, color: x === 4 ? '#d61f26' : '#170509' })
        }
      },
      -0.12,
    )
  },

  /** Le dossard du kilomètre 21. */
  dossard: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#ff8a2b', '#f2452a'),
      rough: 0.55,
    })
    for (let i = 0; i < 12; i++) {
      easel.line(
        poly(
          [
            [0, i * 70],
            [WIDTH, i * 70 - 150],
          ],
          false,
        ),
        i % 2 === 0 ? 14 : 5,
        { color: 'rgba(255, 236, 90, 0.55)', height: 0.56 },
      )
    }
    easel.upright(124, 300, () => {
      easel.fill(rect(-142, -84, 284, 168, 12), { color: '#fdfdfb', rough: 0.7, height: 0.85 })
      easel.fill(rect(-142, -84, 284, 36, 12), { color: '#16181f', rough: 0.5 })
      easel.write('KILOMÈTRE', 0, -64, 30, { color: '#ffe95a' })
      easel.write('21', 0, 22, 132, { color: '#16181f', height: 0.95 })
      for (const [x, y] of [
        [-126, -66],
        [126, -66],
        [-126, 68],
        [126, 68],
      ] as const) {
        easel.fill(disc(x, y, 7), { color: '#dfe5ee', rough: 0.2, metal: 1, height: 1 })
      }
    })
  },
} satisfies Partial<Record<Rare, Art>>
