import { describe, expect, it } from 'vitest'
import { SECTOR_STEP } from './boardGeometry'
import { BOARD_SECTORS } from './heatmap'
import { BOARD_MM, dartAt } from './realBoard'

/** Le point de rayon r au milieu du secteur d'indice i. */
const at = (r: number, i: number) =>
  dartAt(r * Math.sin(i * SECTOR_STEP), r * Math.cos(i * SECTOR_STEP))

describe('dartAt', () => {
  it('reconnaît les deux zones du centre', () => {
    expect(dartAt(0, 0)).toEqual({ sector: 25, mult: 2 })
    expect(dartAt(0, 10)).toEqual({ sector: 25, mult: 1 })
  })

  it('reconnaît simple, triple et double dans les vingt secteurs', () => {
    BOARD_SECTORS.forEach((sector, i) => {
      expect(at(50, i)).toEqual({ sector, mult: 1 })
      expect(at(103, i)).toEqual({ sector, mult: 3 })
      expect(at(130, i)).toEqual({ sector, mult: 1 })
      expect(at(166, i)).toEqual({ sector, mult: 2 })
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
