import { describe, expect, it } from 'vitest'
import { type BreakdownSession, gameBreakdown } from './gameBreakdown'

const session = (
  player_id: string,
  match_id: string | null,
  mode: BreakdownSession['mode'],
  total: number,
  won: boolean | null = null,
  powers: BreakdownSession['powers'] = null,
): BreakdownSession => ({ player_id, match_id, mode, total, won, powers })

describe('gameBreakdown', () => {
  it('au défi, le plus gros total gagne et l’égalité en tête fait match nul', () => {
    const lines = gameBreakdown(
      [
        session('a', 'm1', 'volees', 300),
        session('b', 'm1', 'volees', 200),
        session('a', 'm2', 'volees', 150),
        session('b', 'm2', 'volees', 250),
        session('a', 'm3', 'volees', 200),
        session('b', 'm3', 'volees', 200),
      ],
      'a',
    )
    expect(lines).toEqual([
      {
        key: 'volees',
        label: 'Défi 4 volées',
        played: 3,
        contested: 3,
        wins: 1,
        draws: 1,
        losses: 1,
      },
    ])
  })

  it('ailleurs, c’est le drapeau won qui décide', () => {
    const [line] = gameBreakdown(
      [
        session('a', 'm1', '301', 0, true),
        session('b', 'm1', '301', 120, false),
        session('a', 'm2', '301', 80, false),
        session('b', 'm2', '301', 0, true),
      ],
      'a',
    )
    expect(line).toMatchObject({ label: '301', played: 2, wins: 1, losses: 1, draws: 0 })
  })

  it('une partie seul compte comme jouée, sans victoire ni défaite', () => {
    const [line] = gameBreakdown([session('a', null, 'volees', 300)], 'a')
    expect(line).toMatchObject({ played: 1, contested: 0, wins: 0, losses: 0 })
  })

  it('sépare le défi à pouvoirs du défi et trie par nombre de parties', () => {
    const powers = { draw: [] } as unknown as BreakdownSession['powers']
    const lines = gameBreakdown(
      [
        session('a', 'p1', 'volees', 400, true, powers),
        session('b', 'p1', 'volees', 100, false, powers),
        session('a', 'p2', 'volees', 400, true, powers),
        session('b', 'p2', 'volees', 100, false, powers),
        session('a', 'd1', 'volees', 300),
        session('b', 'd1', 'volees', 100),
      ],
      'a',
    )
    expect(lines.map((l) => [l.key, l.label, l.played])).toEqual([
      ['pouvoirs', 'Défi à pouvoirs', 2],
      ['volees', 'Défi 4 volées', 1],
    ])
  })
})
