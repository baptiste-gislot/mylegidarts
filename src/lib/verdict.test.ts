import { describe, expect, it } from 'vitest'
import { stockSkin } from './dartSkins'
import { BARE } from './rewards'
import { type RecapLine, verdictOf } from './verdict'

const line = (name: string, total: number, won = false): RecapLine => ({
  playerId: name,
  rank: 0,
  skin: stockSkin(0),
  gear: BARE,
  name,
  people: [name],
  total,
  score: `${total}`,
  won,
  record: false,
  sub: null,
})
const names = (lines: RecapLine[] | undefined) => lines?.map((l) => l.name)

describe('verdictOf', () => {
  it('sacre le plus gros total et chambre le plus petit', () => {
    const verdict = verdictOf([line('A', 200), line('B', 310), line('C', 90)])
    expect(names(verdict?.winners)).toEqual(['B'])
    expect(names(verdict?.last)).toEqual(['C'])
  })

  it('suit le vainqueur désigné par le jeu, même avec moins de points', () => {
    const verdict = verdictOf([line('A', 40, true), line('B', 120), line('C', 60)])
    expect(names(verdict?.winners)).toEqual(['A'])
    expect(names(verdict?.last)).toEqual(['C'])
  })

  it('garde les ex æquo, sans dernier quand tout le monde est à égalité', () => {
    const verdict = verdictOf([line('A', 100), line('B', 100)])
    expect(names(verdict?.winners)).toEqual(['A', 'B'])
    expect(verdict?.last).toEqual([])
  })

  it('chambre deux derniers ex æquo, pas trois', () => {
    const two = [line('A', 1, true), line('B', 0), line('C', 0)]
    expect(names(verdictOf(two)?.last)).toEqual(['B', 'C'])
    expect(verdictOf([...two, line('D', 0)])?.last).toEqual([])
  })

  it('ne proclame personne seul au défi, mais fête un 301 fini en solo', () => {
    expect(verdictOf([line('A', 200)])).toBeNull()
    expect(verdictOf([line('A', 301, true)])).toEqual({
      winners: [line('A', 301, true)],
      last: [],
    })
    expect(verdictOf([])).toBeNull()
  })
})
