import { describe, expect, it } from 'vitest'
import { type Badge, computeBadges, FAMILIES } from './badges'
import { collectionOf } from './collection'
import { RARES } from './dartSkins'
import {
  BARE,
  BOARDS,
  givenTo,
  hasWon,
  howTo,
  isOpen,
  prizeOf,
  REWARDS,
  readGear,
  TITLES,
  unclaimed,
  wallOf,
} from './rewards'

const badges = computeBadges([])
const won = (test: (badge: Badge) => boolean) =>
  collectionOf(badges.map((badge) => ({ ...badge, earned: test(badge) })))

it('chaque récompense a sa clé, et se gagne avec un trophée qui existe', () => {
  expect(new Set(REWARDS.map(({ key }) => key)).size).toBe(REWARDS.length)
  const ids = badges.map((badge) => badge.id)
  for (const { by } of REWARDS) if ('badge' in by) expect(ids).toContain(by.badge)
})

it('un trophée ne donne qu’une chose : des fléchettes, un titre ou un impact', () => {
  const given = [
    ...RARES.flatMap(({ badge }) => badge ?? []),
    ...REWARDS.flatMap(({ by }) => ('badge' in by ? by.badge : [])),
  ]
  expect(new Set(given).size).toBe(given.length)
})

it('chaque étagère a sa cible', () => {
  const shelves = BOARDS.flatMap(({ by }) => (by !== 'offert' && 'shelf' in by ? by.shelf : []))
  expect(shelves).toEqual(FAMILIES.map(({ id }) => id))
})

describe('isOpen', () => {
  it('suit le trophée, l’étagère ou le palier', () => {
    const none = won(() => false)
    const shelf = won((badge) => badge.family === 'progression')
    const all = won((badge) => !badge.bonus)
    expect(isOpen({ badge: 'new-peak' }, none)).toBe(false)
    expect(isOpen({ badge: 'new-peak' }, shelf)).toBe(true)
    expect(isOpen({ shelf: 'progression' }, shelf)).toBe(true)
    expect(isOpen({ percent: 25 }, shelf)).toBe(false)
    expect(REWARDS.every(({ by }) => isOpen(by, all))).toBe(true)
  })
})

describe('readGear', () => {
  it('relit une panoplie et écarte ce qu’elle ne connaît pas', () => {
    const gear = { ...BARE, title: TITLES[0].id, board: 'volcan' }
    expect(readGear(JSON.parse(JSON.stringify(gear)))).toEqual(gear)
    expect(readGear({ title: 'roi', board: 12, crown: 'lasers' })).toEqual({
      ...BARE,
      crown: 'lasers',
    })
    expect(readGear(null)).toEqual(BARE)
  })
})

it('une cible offerte est à tous, sans passer par le butin', () => {
  const none = won(() => false)
  expect(BOARDS.filter(({ by }) => isOpen(by, none)).map(({ id }) => id)).toEqual([
    'arrakis',
    'poudlard',
    'etoile',
    'ring',
  ])
  expect(unclaimed(none, [])).toEqual([])
})

it('ne remet que le neuf', () => {
  const shelf = won((badge) => badge.family === 'progression')
  expect(unclaimed(shelf, []).map(({ key }) => key)).toEqual(['board:montagne'])
  expect(unclaimed(shelf, ['board:montagne'])).toEqual([])
})

it('garde une récompense remise, même si l’étagère s’allonge', () => {
  const board = REWARDS.find(({ key }) => key === 'board:montagne')!
  const none = won(() => false)
  expect(hasWon(board, none, [])).toBe(false)
  expect(hasWon(board, none, givenTo({ rewards: ['board:montagne', 3] }))).toBe(true)
  expect(givenTo({ rewards: null })).toEqual([])
})

it('dit ce qu’un trophée débloque', () => {
  expect(prizeOf('killer-win')).toBe('le titre Fine lame')
  expect(prizeOf('centre-25')).toBe('l’impact Pétales')
  expect(prizeOf(RARES[0].badge)).toBe(`les fléchettes ${RARES[0].label}`)
  expect(prizeOf('180-inconnu')).toBeNull()
})

it('range le mur des légendes par date', () => {
  const wall = wallOf([
    { name: 'b', legend_at: '2027-03-01T10:00:00Z' },
    { name: 'x', legend_at: null },
    { name: 'a', legend_at: '2027-02-01T10:00:00Z' },
  ])
  expect(wall.map(({ player, rank }) => `${rank}${player.name}`)).toEqual(['1a', '2b'])
})

it('ne dit rien d’un trophée secret', () => {
  expect(howTo({ badge: 'secret-early-bird' }, badges)).toBe('Trophée secret')
  expect(howTo({ shelf: 'jeux' }, badges)).toBe('Étagère Autres jeux complète')
  expect(howTo({ percent: 75 }, badges)).toBe('75 % de la collection')
})
