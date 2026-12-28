import { describe, expect, it } from 'vitest'
import { SECTOR_STEP } from './boardGeometry'
import { BOARD_SECTORS } from './heatmap'
import { BOARD_MM, dartAt, impactOf } from './realBoard'
import type { Mult } from './scoring'

/** Le point de rayon r au milieu du secteur d'indice i. */
const at = (r: number, i: number) =>
  dartAt(r * Math.sin(i * SECTOR_STEP), r * Math.cos(i * SECTOR_STEP))

describe('dartAt', () => {
  it('reconnaît les deux zones du centre', () => {
    expect(dartAt(0, 0)).toEqual({ sector: 25, mult: 2 })
    expect(dartAt(0, BOARD_MM.bullseye + 1)).toEqual({ sector: 25, mult: 1 })
  })

  it('reconnaît simple, triple et double dans les vingt secteurs', () => {
    BOARD_SECTORS.forEach((sector, i) => {
      expect(at(50, i)).toEqual({ sector, mult: 1 })
      expect(at(BOARD_MM.tripleIn + 1, i)).toEqual({ sector, mult: 3 })
      expect(at(BOARD_MM.tripleOut - 1, i)).toEqual({ sector, mult: 3 })
      expect(at(130, i)).toEqual({ sector, mult: 1 })
      expect(at(BOARD_MM.doubleIn + 1, i)).toEqual({ sector, mult: 2 })
      expect(at(BOARD_MM.doubleOut - 1, i)).toEqual({ sector, mult: 2 })
    })
  })

  it('place le 20 en haut, le 6 à droite, le 3 en bas et le 11 à gauche', () => {
    expect(dartAt(0, 130)?.sector).toBe(20)
    expect(dartAt(130, 0)?.sector).toBe(6)
    expect(dartAt(0, -130)?.sector).toBe(3)
    expect(dartAt(-130, 0)?.sector).toBe(11)
  })

  it('change de secteur de part et d’autre du fil', () => {
    const wire = SECTOR_STEP / 2
    expect(dartAt(130 * Math.sin(wire - 0.01), 130 * Math.cos(wire - 0.01))?.sector).toBe(20)
    expect(dartAt(130 * Math.sin(wire + 0.01), 130 * Math.cos(wire + 0.01))?.sector).toBe(1)
  })

  it('compte la couronne des numéros comme un raté, et ignore l’extérieur', () => {
    expect(dartAt(0, BOARD_MM.doubleOut + 1)).toEqual({ sector: 0, mult: 1 })
    expect(dartAt(0, BOARD_MM.edge + 1)).toBeNull()
  })
})

describe('impactOf', () => {
  it('garde l’impact saisi', () => {
    expect(impactOf({ sector: 20, mult: 3, x: -4, y: 103 })).toEqual({
      sector: 20,
      mult: 3,
      x: -4,
      y: 103,
    })
  })

  it('place une fléchette sans impact au milieu de son segment, sur toute la cible', () => {
    for (const sector of [...BOARD_SECTORS, 25]) {
      for (const mult of (sector === 25 ? [1, 2] : [1, 2, 3]) as Mult[]) {
        const impact = impactOf({ sector, mult })!
        expect(dartAt(impact.x, impact.y)).toEqual({ sector, mult })
      }
    }
  })

  it('replace la fléchette quand un pouvoir a changé son segment', () => {
    const moved = impactOf({ sector: 1, mult: 3, x: -4, y: 103 })!
    expect(dartAt(moved.x, moved.y)).toEqual({ sector: 1, mult: 3 })
  })

  it('dessine un raté sur la couronne, pas un raté au mur', () => {
    expect(impactOf({ sector: 0, mult: 1, x: 0, y: 200 })).toMatchObject({ x: 0, y: 200 })
    expect(impactOf({ sector: 0, mult: 1 })).toBeNull()
  })
})
