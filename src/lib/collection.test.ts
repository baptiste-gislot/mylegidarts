import { describe, expect, it } from 'vitest'
import { type Badge, computeBadges, type Family } from './badges'
import { closest, collectionOf } from './collection'

const badges = computeBadges([])
const win = (test: (badge: Badge) => boolean) =>
  badges.map((badge) => ({ ...badge, earned: test(badge) }))
const core = badges.filter((badge) => !badge.bonus)

describe('collectionOf', () => {
  it('laisse les deux 180 hors du 100 %', () => {
    expect(badges.filter((badge) => badge.bonus).map((badge) => badge.id)).toEqual([
      '180',
      'double-180',
    ])
    expect(core).toHaveLength(139)
    expect(collectionOf(win((badge) => !badge.bonus)).percent).toBe(100)
    expect(collectionOf(win(() => true)).percent).toBe(102)
  })

  it('n’affiche jamais 100 % avant le dernier trophée, même avec les bonus', () => {
    expect(collectionOf(win((badge) => badge.id !== 'bull')).percent).toBe(99)
    expect(collectionOf(win(() => false)).percent).toBe(0)
  })

  it('finit une étagère sans ses bonus', () => {
    const scores = (badge: Badge) => badge.family === 'scores' && !badge.bonus
    expect(collectionOf(win(scores)).shelves).toEqual(['scores'])
    expect(collectionOf(win((badge) => scores(badge) && badge.id !== 'big')).shelves).toEqual([])
  })
})

describe('closest', () => {
  const at = (id: string, now: number, target: number, adds: boolean): Badge => ({
    id,
    family: 'precision',
    icon: '',
    label: id,
    description: '',
    earned: false,
    progress: { now, target, adds },
  })

  it('range les cumuls avant les exploits au même point', () => {
    const list = [at('exploit', 90, 100, false), at('cumul', 90, 100, true), at('loin', 1, 9, true)]
    expect(closest(list, 2).map((badge) => badge.id)).toEqual(['cumul', 'exploit'])
  })

  it('écarte les bonus et ce qui n’est pas commencé', () => {
    const list = [{ ...at('180', 1, 2, true), bonus: true }, at('zero', 0, 10, true)]
    expect(closest(list, 3)).toEqual([])
  })
})

describe('les énigmes des secrets', () => {
  const secrets = badges.filter((badge) => badge.secret)

  it('chaque étagère en révèle au moins trois', () => {
    const shelves = new Map<Family, number>()
    for (const { clue } of secrets) shelves.set(clue!.shelf, (shelves.get(clue!.shelf) ?? 0) + 1)
    expect(shelves.size).toBe(8)
    expect(Math.min(...shelves.values())).toBe(3)
  })

  it('restent cachées tant que l’étagère n’est pas finie', () => {
    expect(secrets.every(({ clue }) => clue?.text === null)).toBe(true)
  })

  it('un secret ne montre pas où il en est', () => {
    expect(secrets.every(({ progress }) => progress === undefined)).toBe(true)
  })
})
