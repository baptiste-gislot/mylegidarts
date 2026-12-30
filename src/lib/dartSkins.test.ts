import { describe, expect, it } from 'vitest'
import { computeBadges } from './badges'
import {
  type DartSkin,
  ownModel,
  PRESTIGE,
  RARES,
  readSkin,
  SAGAS,
  skinColor,
  skinOf,
  stockSkin,
} from './dartSkins'
import { playerColor } from './playerColors'

const skin: DartSkin = { shape: 'poire', color: '#3fa7ff', barrel: 'noir', rare: null }
const read = (dart: unknown, name = 'Simon') => readSkin({ name, dart })

describe('readSkin', () => {
  it('relit ce qui a été enregistré', () => {
    expect(read(JSON.parse(JSON.stringify(skin)))).toEqual(skin)
  })

  it('écarte ce qu’il ne connaît pas', () => {
    expect(read(null)).toBeNull()
    expect(read({ ...skin, shape: 'triangle' })).toBeNull()
    expect(read({ ...skin, color: 'url(x)' })).toBeNull()
    expect(read({ ...skin, rare: 'platine' })).toEqual(skin)
  })

  it('ne laisse un modèle exclusif qu’à son joueur, accents et casse à part', () => {
    const trex = { ...skin, rare: 'trex' }
    expect(read(trex, 'claire ')).toEqual(trex)
    expect(read({ ...skin, rare: 'costume' }, 'CESAR')?.rare).toBe('costume')
    expect(read(trex, 'Martin')).toEqual(skin)
    expect(read({ ...skin, rare: 'or' }, 'Martin')?.rare).toBe('or')
  })
})

describe('skinOf', () => {
  it('prend les fléchettes du joueur, sinon celles de son rang', () => {
    expect(skinOf({ name: 'Simon', dart: skin }, 1)).toEqual(skin)
    expect(skinOf({ name: 'Simon' }, 1)).toEqual(stockSkin(1))
    expect(skinColor(skinOf(undefined, 2))).toBe(playerColor(2))
  })

  it('donne à un modèle rare sa propre couleur', () => {
    expect(skinColor({ ...skin, rare: 'or' })).toBe('#ffcf4a')
  })
})

it('chaque modèle de prestige se gagne avec un trophée qui existe', () => {
  const badges = computeBadges([]).map((badge) => badge.id)
  for (const { id, badge } of PRESTIGE) {
    if (id === 'diamant') expect(badge).toBeNull()
    else expect(badges).toContain(badge)
  }
})

it('un trophée ne débloque qu’un modèle, et un modèle n’a qu’un nom', () => {
  for (const key of ['id', 'label'] as const) {
    expect(new Set(RARES.map((rare) => rare[key])).size).toBe(RARES.length)
  }
  expect(new Set(PRESTIGE.map(({ badge }) => badge)).size).toBe(PRESTIGE.length)
})

it('un modèle d’univers est offert à tous', () => {
  expect(SAGAS.map(({ label, models }) => [label, models.length])).toEqual([
    ['Dune', 3],
    ['Harry Potter', 4],
    ['Star Wars', 4],
    ['Rocky', 3],
  ])
  for (const { id, badge } of SAGAS.flatMap(({ models }) => models)) {
    expect(badge).toBeNull()
    expect(read({ ...skin, rare: id })?.rare).toBe(id)
  }
})

it('un modèle exclusif a son joueur, un seul, et aucun trophée', () => {
  const owned = RARES.flatMap((rare) => ('owner' in rare ? rare : []))
  expect(owned).toHaveLength(15)
  for (const rare of owned) {
    expect(rare.badge).toBeNull()
    expect(ownModel(rare.owner)).toBe(rare)
  }
  expect(ownModel('Privel')?.id).toBe('usa')
  expect(ownModel('Martin')?.id).toBe('touchdown')
  expect(ownModel('Simon')).toBeUndefined()
})
