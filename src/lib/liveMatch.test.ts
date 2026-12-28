import { describe, expect, it } from 'vitest'
import { freshestMatches, type LiveMatch } from './liveMatch'

const live = (id: string, startedAt: string, updatedAt: string, round = ''): LiveMatch => ({
  id,
  startedAt,
  updatedAt,
  finished: false,
  round,
  rows: [],
})

describe('freshestMatches', () => {
  it('garde l’état le plus récent de chaque partie, la plus ancienne d’abord', () => {
    const matches = freshestMatches([
      live('b', '10:05', '10:06'),
      live('a', '10:00', '10:09', 'volée 3'),
      live('a', '10:00', '10:07', 'volée 2'),
    ])
    expect(matches.map((m) => [m.id, m.round])).toEqual([
      ['a', 'volée 3'],
      ['b', ''],
    ])
  })

  it('ignore le format d’une ancienne version', () => {
    expect(freshestMatches([{ id: 'x', startedAt: '10:00' }])).toEqual([])
  })
})
