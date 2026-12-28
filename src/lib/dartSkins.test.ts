import { describe, expect, it } from 'vitest'
import { computeBadges } from './badges'
import { type DartSkin, RARES, readSkin, skinColor, skinOf, stockSkin } from './dartSkins'
import { playerColor } from './playerColors'

const skin: DartSkin = { shape: 'poire', color: '#3fa7ff', barrel: 'noir', rare: null }

describe('readSkin', () => {
  it('relit ce qui a été enregistré', () => {
    expect(readSkin(JSON.parse(JSON.stringify(skin)))).toEqual(skin)
  })

  it('écarte ce qu’il ne connaît pas', () => {
    expect(readSkin(null)).toBeNull()
    expect(readSkin({ ...skin, shape: 'triangle' })).toBeNull()
    expect(readSkin({ ...skin, color: 'url(x)' })).toBeNull()
    expect(readSkin({ ...skin, rare: 'platine' })).toEqual(skin)
  })
})

describe('skinOf', () => {
  it('prend les fléchettes du joueur, sinon celles de son rang', () => {
    expect(skinOf({ dart: skin }, 1)).toEqual(skin)
    expect(skinOf({}, 1)).toEqual(stockSkin(1))
    expect(skinColor(skinOf(undefined, 2))).toBe(playerColor(2))
  })

  it('donne à un modèle rare sa propre couleur', () => {
    expect(skinColor({ ...skin, rare: 'or' })).toBe('#ffcf4a')
  })
})

it('chaque modèle rare se gagne avec un trophée qui existe', () => {
  const badges = computeBadges([]).map((badge) => badge.id)
  for (const { id, badge } of RARES) {
    if (id === 'diamant') expect(badge).toBeNull()
    else expect(badges).toContain(badge)
  }
})

it('un trophée ne débloque qu’un modèle, et un modèle n’a qu’un nom', () => {
  for (const key of ['id', 'label', 'badge'] as const) {
    expect(new Set(RARES.map((rare) => rare[key])).size).toBe(RARES.length)
  }
})
