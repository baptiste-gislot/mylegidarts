import { describe, expect, it } from 'vitest'
import type { Badge } from './badges'
import type { PlayedGame } from './career'
import type { Dart } from './scoring'
import { lineUp, type PlayerRecord, unlockedBy, withMatch } from './unlocks'

const dart = (sector: number, mult: Dart['mult'] = 1): Dart => ({ sector, mult })
const totalOf = (darts: Dart[]) => darts.reduce((sum, d) => sum + d.sector * d.mult, 0)

/** Un défi de douze fléchettes, joué le jour donné de décembre 2026. */
function challenge(player: string, match: string, day: number, darts: Dart[]): PlayedGame {
  const full = [...darts, ...Array<Dart>(12 - darts.length).fill(dart(1))]
  return {
    player_id: player,
    match_id: match,
    darts: full,
    total: totalOf(full),
    mode: 'volees',
    won: null,
    powers: null,
    created_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`,
  }
}

const record = (games: PlayedGame[], rest: Partial<PlayerRecord> = {}): PlayerRecord => ({
  playerId: 'moi',
  games,
  tournaments: [],
  ...rest,
})
const ids = (badges: Badge[]) => badges.map((badge) => badge.id)
const solo = (id: string) => ({ id, tournament: null })

describe('unlockedBy', () => {
  it('annonce ce que la partie apporte, pas ce que le joueur avait déjà', () => {
    const bull = [dart(25, 2)]
    const games = [
      challenge('moi', 'm1', 1, bull),
      challenge('moi', 'm2', 2, [dart(20, 3), ...bull]),
    ]
    expect(ids(unlockedBy(solo('m1'), record(games.slice(0, 1))))).toContain('bull')
    expect(ids(unlockedBy(solo('m2'), record(games)))).not.toContain('bull')
  })

  it('n’annonce rien pour une partie sans exploit', () => {
    const plain = Array<Dart>(12).fill(dart(1))
    const games = [challenge('moi', 'm1', 1, plain), challenge('moi', 'm2', 2, plain)]
    expect(unlockedBy(solo('m2'), record(games))).toEqual([])
  })

  it('compte les trophées de cumul au passage du seuil', () => {
    const games = Array.from({ length: 10 }, (_, i) => challenge('moi', `m${i}`, i + 1, []))
    expect(ids(unlockedBy(solo('m9'), record(games)))).toContain('regular')
    expect(ids(unlockedBy(solo('m8'), record(games.slice(0, 9))))).not.toContain('regular')
  })

  it('compte les duels jusqu’à cette partie', () => {
    const won = (i: number) => [
      challenge('moi', `m${i}`, i + 1, [dart(20)]),
      challenge('lui', `m${i}`, i + 1, []),
    ]
    const games = Array.from({ length: 11 }, (_, i) => won(i)).flat()
    expect(ids(unlockedBy(solo('m9'), record(games.slice(0, 20))))).toEqual(
      expect.arrayContaining(['duels-10', 'nemesis']),
    )
    expect(ids(unlockedBy(solo('m10'), record(games)))).not.toContain('nemesis')
  })

  it('annonce l’entrée en tournoi à la première rencontre seulement', () => {
    const def = {
      id: 't',
      mode: 'volees' as const,
      pools: [['moi', 'lui', 'elle']],
      forfeits: [],
      tiebreaks: {},
    }
    const session = (slot: string, day: number) => ({
      player_id: 'moi',
      total: 100,
      won: null,
      tournament_slot: slot,
      created_at: `2026-12-0${day}T12:00:00Z`,
    })
    const games = [challenge('moi', 'm1', 1, []), challenge('moi', 'm2', 2, [])]
    const first = record(games.slice(0, 1), {
      tournaments: [{ def, sessions: [session('a', 1)] }],
    })
    const second = record(games, {
      tournaments: [{ def, sessions: [session('a', 1), session('b', 2)] }],
    })
    expect(ids(unlockedBy({ id: 'm1', tournament: { id: 't', slot: 'a' } }, first))).toContain(
      'tournament-in',
    )
    expect(ids(unlockedBy({ id: 'm2', tournament: { id: 't', slot: 'b' } }, second))).not.toContain(
      'tournament-in',
    )
  })
})

describe('withMatch', () => {
  const played = [challenge('moi', 'm2', 2, [dart(25, 2)]), challenge('lui', 'm2', 2, [])]

  it('ajoute la partie à la carrière', () => {
    const before = record([challenge('moi', 'm1', 1, [])])
    const after = withMatch(solo('m2'), before, played)
    expect(after.games).toHaveLength(3)
    expect(ids(unlockedBy(solo('m2'), after))).toContain('bull')
  })

  it('ne la compte pas deux fois si la base l’a déjà rendue', () => {
    expect(withMatch(solo('m2'), record(played), played).games).toHaveLength(2)
  })

  it('l’inscrit au tournoi dont elle joue la rencontre', () => {
    const def = { id: 't', mode: 'volees' as const, pools: [], forfeits: [], tiebreaks: {} }
    const match = { id: 'm2', tournament: { id: 't', slot: 'a' } }
    const after = withMatch(match, record([], { tournaments: [{ def, sessions: [] }] }), played)
    expect(after.tournaments[0].sessions.map((s) => s.tournament_slot)).toEqual(['a', 'a'])
  })
})

describe('lineUp', () => {
  const unlock = (playerId: string, id: string) => ({
    playerId,
    badge: { id, family: id.startsWith('secret') ? 'secrets' : 'precision' } as Badge,
  })

  it('garde le plus rare pour la fin, joueur par joueur', () => {
    const shown = lineUp([unlock('a', '180'), unlock('b', 'big'), unlock('a', 'bull')])
    expect(shown.map(({ playerId, badge }) => `${playerId}:${badge.id}`)).toEqual([
      'a:bull',
      'a:180',
      'b:big',
    ])
  })

  it('en cas d’abondance, sert chaque joueur avant d’en rajouter à un autre', () => {
    const shown = lineUp(
      [unlock('a', 'bull'), unlock('a', 'big'), unlock('a', '180'), unlock('b', 'clean')],
      2,
    )
    expect(shown.map(({ badge }) => badge.id)).toEqual(['180', 'clean'])
  })
})
