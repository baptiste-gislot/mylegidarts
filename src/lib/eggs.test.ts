import { describe, expect, it } from 'vitest'
import {
  eggFor,
  feelsLucky,
  grazesWire,
  PLAYER_EGG_ODDS,
  standing,
  type VolleyMoment,
} from './eggs'
import { BOARD_MM } from './realBoard'
import type { Dart, Mult } from './scoring'

const d = (sector: number, mult: Mult = 1): Dart => ({ sector, mult })
const lucky = (player: string) => {
  for (let i = 0; ; i++) if (feelsLucky(`m${i}`, player)) return `m${i}`
}
const moment = (volley: Dart[], over: Partial<VolleyMoment> = {}): VolleyMoment => ({
  volley,
  player: 'Simon',
  matchId: 'm',
  index: 1,
  last: false,
  total: null,
  previous: null,
  tookLead: false,
  trailing: false,
  ...over,
})
const id = (m: VolleyMoment, played: string[] = []) => eggFor(m, new Set(played))?.id ?? null

describe('eggFor', () => {
  it('reconnaît les volées cachées, dans n’importe quel ordre', () => {
    expect(id(moment([d(5), d(20), d(1)]))).toBe('petit-dejeuner')
    expect(id(moment([d(0), d(0), d(0)]))).toBe('courant-air')
    expect(id(moment([d(14, 3), d(0), d(0)]))).toBe('reponse')
    expect(id(moment([d(19, 3), d(12), d(0)]))).toBe('nice')
  })

  it('ne confond pas un autre 26 avec le petit déjeuner', () => {
    expect(id(moment([d(13, 2), d(0), d(0)]))).toBeNull()
  })

  it('ne cherche le 404 que dans le total du défi', () => {
    expect(id(moment([d(20), d(20), d(7)], { total: 404 }))).toBe('404')
    expect(id(moment([d(20), d(20), d(7)], { total: 405 }))).toBeNull()
  })

  it('ne joue chaque clin d’œil qu’une fois par partie', () => {
    expect(id(moment([d(0), d(0), d(0)]), ['courant-air'])).toBeNull()
  })

  it('retrouve un joueur par son nom, accents et casse compris', () => {
    const matchId = lucky('CÉSAR')
    expect(id(moment([d(16), d(2), d(3)], { player: 'CÉSAR', matchId }))).toBe('cesar')
    expect(id(moment([d(17), d(2), d(3)], { player: 'CÉSAR', matchId }))).toBeNull()
    expect(id(moment([d(16), d(2), d(3)], { player: 'Simon', matchId }))).toBeNull()
  })

  it('distingue les deux Adrien', () => {
    const w = { player: 'Adrien W', matchId: lucky('Adrien W') }
    expect(id(moment([d(8), d(20), d(3)], w))).toBe('adrien-w')
    const l = { player: 'Adrien L', matchId: lucky('Adrien L') }
    expect(id(moment([d(8), d(20), d(3)], l))).toBeNull()
  })

  it('fait passer la volée avant le joueur', () => {
    const m = moment([d(0), d(0), d(0)], { player: 'Privel', matchId: lucky('Privel') })
    expect(id(m)).toBe('courant-air')
    expect(id(m, ['courant-air'])).toBe('privel')
  })

  it('ignore une volée écourtée', () => {
    expect(id(moment([d(0), d(0)]))).toBeNull()
  })
})

describe('feelsLucky', () => {
  it('sort environ une partie sur trois, toujours pareil pour la même partie', () => {
    const draws = Array.from({ length: 3000 }, (_, i) => feelsLucky(`partie-${i}`, 'Léa'))
    const share = draws.filter(Boolean).length / draws.length
    expect(share).toBeGreaterThan(1 / PLAYER_EGG_ODDS - 0.05)
    expect(share).toBeLessThan(1 / PLAYER_EGG_ODDS + 0.05)
    expect(feelsLucky('partie-1', 'Léa')).toBe(draws[1])
  })
})

describe('grazesWire', () => {
  it('mesure la distance aux cercles et aux rayons', () => {
    expect(grazesWire({ ...d(20, 3), x: 0, y: BOARD_MM.tripleOut - 1 })).toBe(true)
    expect(grazesWire({ ...d(20, 3), x: 0, y: 103 })).toBe(false)
    const edge = Math.PI / 20
    expect(grazesWire({ ...d(20), x: 130 * Math.sin(edge), y: 130 * Math.cos(edge) })).toBe(true)
    expect(grazesWire({ ...d(20), x: 0, y: 130 })).toBe(false)
  })
})

describe('standing', () => {
  it('dit qui prend la tête et qui ferme la marche, seul', () => {
    expect(standing([120, 100], 0, 60)).toEqual({ tookLead: true, trailing: false })
    expect(standing([120, 100], 0, 110)).toEqual({ tookLead: false, trailing: false })
    expect(standing([80, 100, 90], 0, 60)).toEqual({ tookLead: false, trailing: true })
    expect(standing([90, 100, 90], 0, 60)).toEqual({ tookLead: false, trailing: false })
    expect(standing([90], 0, 60)).toEqual({ tookLead: false, trailing: false })
  })
})
