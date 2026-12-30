import type { Rare } from '@/lib/dartSkins'
import {
  type Art,
  curve,
  dice,
  disc,
  HEIGHT,
  type Ink,
  oval,
  poly,
  rect,
  star,
  WIDTH,
  wholeFace,
} from './easel'

/** Le cœur de l'ailette, où se pose chaque emblème. */
const [CX, CY] = [116, 284]

export const ROCKY_ART = {
  /** Le peignoir de satin noir, brodé d'or. */
  etalon: (easel) => {
    easel.fill(wholeFace(), { color: '#131217', rough: 0.35 })
    // Le satin accroche la lumière sur chaque pli.
    for (let i = 0; i < 7; i++) {
      const x = i * 42 - 10
      easel.fill(
        poly([
          [x, 0],
          [x + 30, 0],
          [x + 52, HEIGHT],
          [x + 14, HEIGHT],
        ]),
        {
          color: easel.blend(
            [x, 0],
            [x + 46, 0],
            'rgba(150, 150, 180, 0)',
            'rgba(150, 150, 180, 0.3)',
            'rgba(150, 150, 180, 0)',
          ),
          rough: 0.2,
        },
      )
    }
    const gold: Ink = {
      color: easel.blend([0, 0], [WIDTH, HEIGHT], '#fff0b0', '#eeb93e', '#b97f1c'),
      rough: 0.25,
      metal: 0.9,
      height: 0.95,
    }
    for (const [y, tall] of [
      [66, 20],
      [94, 6],
      [462, 6],
      [476, 20],
    ]) {
      easel.fill(rect(0, y, WIDTH, tall), gold)
    }
    easel.upright(CX, CY, () => {
      easel.write('ÉTALON', 4, -46, 68, { ...gold, color: '#f6c750' })
      easel.write('ITALIEN', 4, 44, 68, { ...gold, color: '#f6c750' })
      easel.fill(rect(-106, -4, 88, 5, 2), gold)
      easel.fill(rect(26, -4, 88, 5, 2), gold)
      easel.fill(star(4, -1, 13, 5, 0.42), gold)
      for (const x of [-60, 4, 68]) easel.fill(star(x, 94, 10, 5, 0.42), gold)
    })
  },

  /** Les gants rouges, lacés de blanc. */
  gants: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.glow(CX, CY, 350, '#2f3f78', '#18224a', '#0b1026'),
      rough: 0.7,
    })
    for (const [y, color] of [
      [58, '#f4f1ea'],
      [80, '#d0202c'],
      [478, '#d0202c'],
      [500, '#f4f1ea'],
    ] as const) {
      easel.fill(rect(0, y, WIDTH, 20), { color, rough: 0.6, height: 0.6 })
    }
    easel.upright(CX, CY, () => {
      const outline: Ink = { color: '#4d060c', rough: 0.4, height: 0.7 }
      const leather: Ink = {
        color: easel.glow(-16, -50, 130, '#ff7a6a', '#dc2430', '#8c0c18'),
        rough: 0.12,
        height: 1,
      }
      const fist = new Path2D()
      fist.moveTo(-34, 38)
      fist.bezierCurveTo(-54, 10, -66, -34, -50, -70)
      fist.bezierCurveTo(-34, -108, 40, -112, 64, -78)
      fist.bezierCurveTo(86, -44, 74, 8, 50, 38)
      fist.closePath()
      const thumb = new Path2D()
      thumb.moveTo(-32, 36)
      thumb.bezierCurveTo(-82, 24, -98, -24, -80, -46)
      thumb.bezierCurveTo(-62, -62, -46, -36, -34, -12)
      thumb.bezierCurveTo(-24, 6, -16, 22, -32, 36)
      thumb.closePath()
      const cuff = poly([
        [-40, 38],
        [56, 38],
        [64, 98],
        [-48, 98],
      ])
      easel.fill(cuff, { color: '#f7f3ea', rough: 0.55, height: 0.85 })
      easel.line(cuff, 5, outline)
      for (const glove of [fist, thumb]) {
        easel.fill(glove, leather)
        easel.line(glove, 6, outline)
      }
      // Les coutures des doigts et l'éclat du cuir.
      easel.line(
        curve([
          [-40, -44],
          [4, -28],
          [62, -40],
        ]),
        4,
        { color: '#7c0a14', height: 0.5 },
      )
      easel.fill(oval(-6, -82, 34, 9, -0.12), { color: 'rgba(255, 235, 225, 0.65)' })
      easel.fill(oval(-76, -28, 5, 13, 0.3), { color: 'rgba(255, 235, 225, 0.55)' })
      const lace: Ink = { color: '#c01c28', rough: 0.5, height: 1 }
      for (let i = 0; i < 3; i++) {
        const y = 50 + i * 15
        for (const [from, to] of [
          [-8, 24],
          [24, -8],
        ]) {
          easel.line(
            poly(
              [
                [from, y],
                [to, y + 11],
              ],
              false,
            ),
            4.5,
            lace,
          )
        }
      }
    })
  },

  /** L'œil du tigre, au milieu des rayures. */
  tigre: (easel) => {
    easel.fill(wholeFace(), {
      color: easel.glow(CX, CY, 340, '#ffb347', '#f07c1a', '#b84a0a'),
      rough: 0.85,
    })
    const roll = dice(71)
    // Le poil, couché vers l'arrière.
    for (let i = 0; i < 1500; i++) {
      const [x, y, long] = [roll() * WIDTH, roll() * HEIGHT, 8 + roll() * 16]
      easel.line(
        poly(
          [
            [x, y],
            [x + (roll() - 0.5) * 6, y - long],
          ],
          false,
        ),
        1.3,
        {
          color: roll() > 0.5 ? 'rgba(255, 224, 160, 0.4)' : 'rgba(110, 40, 4, 0.32)',
          height: 0.4 + roll() * 0.3,
        },
      )
    }
    easel.upright(CX, CY, () => {
      const black: Ink = { color: '#160c08', rough: 0.7, height: 0.62 }
      // Chaque rayure s'effile vers l'œil.
      for (const [x, y, tipX, tipY, wide] of [
        [-190, -130, -112, -44, 30],
        [-240, -20, -142, 0, 26],
        [-190, 140, -108, 58, 32],
        [-104, -140, -62, -70, 28],
        [-96, 150, -56, 78, 28],
        [-10, -140, 2, -84, 26],
        [0, 156, 8, 86, 28],
        [92, -140, 66, -72, 30],
        [104, 150, 70, 76, 30],
        [190, -130, 124, -44, 32],
        [240, -14, 150, -6, 28],
        [196, 136, 122, 52, 32],
      ]) {
        const [dx, dy] = [tipX - x, tipY - y]
        const size = Math.hypot(dx, dy)
        const [nx, ny] = [(-dy / size) * wide, (dx / size) * wide]
        easel.fill(
          poly([
            [x - nx, y - ny],
            [x + dx * 0.5 - nx * 0.9, y + dy * 0.5 - ny * 0.2],
            [tipX, tipY],
            [x + dx * 0.45 + nx * 0.2, y + dy * 0.45 + ny * 0.7],
            [x + nx, y + ny],
          ]),
          black,
        )
      }
      const lids = new Path2D()
      lids.moveTo(-126, 26)
      lids.quadraticCurveTo(-34, -98, 122, -22)
      lids.quadraticCurveTo(44, 84, -126, 26)
      lids.closePath()
      easel.line(lids, 38, { color: '#fff1d8', rough: 0.9, height: 0.6 })
      easel.line(lids, 20, { color: '#120a06', rough: 0.5, height: 0.8 })
      easel.fill(lids, { color: '#2a1204', rough: 0.1, height: 0.6 })
      easel.within(lids, () => {
        easel.fill(disc(4, -6, 58), {
          color: easel.glow(4, -6, 58, '#fff6a0', '#ffc52a', '#e06a08'),
          rough: 0.05,
          height: 0.8,
        })
        for (let i = 0; i < 30; i++) {
          const angle = (i / 30) * Math.PI * 2
          easel.line(
            poly(
              [
                [4 + Math.cos(angle) * 24, -6 + Math.sin(angle) * 24],
                [4 + Math.cos(angle) * 52, -6 + Math.sin(angle) * 52],
              ],
              false,
            ),
            2,
            { color: 'rgba(130, 50, 4, 0.5)' },
          )
        }
        easel.line(disc(4, -6, 58), 5, { color: '#5c2404' })
        easel.fill(disc(4, -6, 21), { color: '#080504', rough: 0.04 })
        easel.fill(oval(-14, -26, 13, 9, -0.5), { color: 'rgba(255, 255, 255, 0.95)' })
      })
    })
  },
} satisfies Partial<Record<Rare, Art>>
