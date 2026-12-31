import { describe, expect, it } from 'vitest'
import {
  BIG_SESSION,
  computeBadges,
  FAMILIES,
  FOURTH_SECRETS_SINCE,
  type LeagueLife,
  MORE_SECRETS_SINCE,
  NEMESIS_WINS,
  SECRETS_SINCE,
  THIRD_SECRETS_SINCE,
} from './badges'
import type { PlayedGame } from './career'
import type { Dart } from './scoring'
import { bracketSlot, poolSlot, type TournamentDef, type TournamentSession } from './tournament'

const d = (sector: number, mult: 1 | 2 | 3 = 1): Dart => ({ sector, mult })
const session = (darts: Dart[], created_at = '2027-01-15T12:00:00Z') => ({
  darts,
  created_at,
  total: darts.reduce((s, x) => s + x.sector * x.mult, 0),
})

const badge = (sessions: ReturnType<typeof session>[], id: string) =>
  computeBadges(sessions).find((b) => b.id === id)!

describe('computeBadges', () => {
  it('liste tous les trophées, verrouillés sans historique', () => {
    const badges = computeBadges([])
    expect(badges.length).toBeGreaterThan(0)
    expect(badges.every((b) => !b.earned)).toBe(true)
  })

  it('débloque 180 puis Récidiviste selon le nombre de volées parfaites', () => {
    const perfect = [d(20, 3), d(20, 3), d(20, 3)]
    const one = [session([...perfect, d(1), d(1), d(1)])]
    expect(badge(one, '180').earned).toBe(true)
    expect(badge(one, 'double-180').earned).toBe(false)
    const two = [session([...perfect, ...perfect])]
    expect(badge(two, 'double-180').earned).toBe(true)
  })

  it('Mouche exige le bullseye, pas le simple 25', () => {
    expect(badge([session([d(25, 1)])], 'bull').earned).toBe(false)
    expect(badge([session([d(25, 2)])], 'bull').earned).toBe(true)
  })

  it('Sans bavure exige une session complète sans raté', () => {
    const clean = Array(12).fill(d(20))
    const short = Array(6).fill(d(20))
    const missed = [...Array(11).fill(d(20)), d(0)]
    expect(badge([session(clean)], 'clean').earned).toBe(true)
    expect(badge([session(short)], 'clean').earned).toBe(false)
    expect(badge([session(missed)], 'clean').earned).toBe(false)
  })

  it('Grosse artillerie se joue au total de session', () => {
    const big = { ...session([]), total: BIG_SESSION }
    const small = { ...session([]), total: BIG_SESSION - 1 }
    expect(badge([big], 'big').earned).toBe(true)
    expect(badge([small], 'big').earned).toBe(false)
  })

  it('débloque les trophées secrets sur les parties d’après la mise en ligne', () => {
    const won = [
      ['secret-air', [d(0), d(0), d(0)]],
      ['secret-breakfast', [d(1), d(20), d(5)]],
      ['secret-42', [d(14, 3), d(0), d(0)]],
      ['secret-69', [d(19, 3), d(12), d(0)]],
    ] as const
    for (const [id, darts] of won) {
      expect(badge([session([...darts])], id)).toMatchObject({ earned: true, secret: true })
      expect(badge([session([...darts], '2026-12-01T12:00:00Z')], id).earned).toBe(false)
    }
    expect(badge([{ ...session([]), total: 404 }], 'secret-404').earned).toBe(true)
    expect(new Date(SECRETS_SINCE).getTime()).not.toBeNaN()
  })
})

// ---------- Trophées calibrés sur l'historique de la ligue ----------

const miss = d(0)
/** Une volée de ce total : un triple, un double et un simple au plus. */
const hand = (total: number): Dart[] => {
  const faces = [
    miss,
    ...[1, 2, 3].flatMap((m) => Array.from({ length: 20 }, (_, i) => d(i + 1, m as 1 | 2 | 3))),
  ]
  const value = (dart: Dart) => dart.sector * dart.mult
  for (const a of faces)
    for (const b of faces) {
      const c = faces.find((dart) => value(a) + value(b) + value(dart) === total)
      if (c) return [a, b, c]
    }
  throw new Error(`Volée impossible : ${total}`)
}
const game = (...scores: number[]) => session(scores.flatMap(hand))
const flat = (total: number) => ({ ...session([]), total })
const repeat = <T>(n: number, item: T): T[] => Array.from({ length: n }, () => item)
const DUD = [miss, miss, miss]

type Sessions = ReturnType<typeof session>[]

/** Sur des défis seuls : ce qui débloque, puis ce qui manque de peu. */
const CHALLENGE_CASES: Record<string, [won: Sessions, short: Sessions]> = {
  'full-range': [[session([d(1), d(2, 2), d(3, 3)])], [session([d(1), d(2, 2), d(3, 2)])]],
  'board-tour': [
    [session(Array.from({ length: 20 }, (_, i) => d(i + 1)))],
    [session([...Array.from({ length: 19 }, (_, i) => d(i + 1)), d(25), miss])],
  ],
  'double-centre': [[session([d(25), d(25, 2), miss])], [session([miss, miss, d(25), d(25)])]],
  'three-of-a-kind': [
    [session([d(7), d(7, 3), d(7)])],
    [session(DUD), session([d(7), d(7), d(8)])],
  ],
  'doubles-game': [
    [session([d(1, 2), d(2, 2), miss, d(3, 2)])],
    [session([d(1, 2), d(2, 2), d(25, 2)]), session([d(1, 2)])],
  ],
  'centre-25': [[session(repeat(25, d(25)))], [session(repeat(24, d(25)))]],
  'triples-game': [
    [session(repeat(5, d(1, 3)))],
    [session(repeat(4, d(1, 3))), session([d(1, 3)])],
  ],
  'triples-100': [[session(repeat(100, d(1, 3)))], [session(repeat(99, d(1, 3)))]],
  'doubles-50': [[session(repeat(50, d(1, 2)))], [session([...repeat(49, d(1, 2)), d(25, 2)])]],
  'home-of-20': [[session(repeat(25, d(20, 3)))], [session([...repeat(24, d(20, 3)), d(20)])]],
  'triple-each-volley': [
    [session(repeat(4, [d(1, 3), miss, miss]).flat())],
    [session([...repeat(3, [d(1, 3), miss, miss]).flat(), ...DUD]), session([d(1, 3), miss, miss])],
  ],
  'three-triples': [
    [session([d(1, 3), d(2, 3), d(3, 3)])],
    [session([miss, d(1, 3), d(2, 3), d(3, 3), miss, miss])],
  ],
  'bull-5': [[session(repeat(5, d(25, 2)))], [session([...repeat(4, d(25, 2)), d(25)])]],
  'hidden-shanghai': [
    [session([d(9, 2), d(9), d(9, 3)])],
    [session([d(9, 2), d(9), d(8, 3)]), session([d(9, 2), d(9, 2), d(9, 3)])],
  ],
  'all-triples': [
    [session(Array.from({ length: 20 }, (_, i) => d(i + 1, 3)))],
    [session([...Array.from({ length: 19 }, (_, i) => d(i + 1, 3)), d(20, 2)])],
  ],
  'triples-250': [[session(repeat(250, d(1, 3)))], [session(repeat(249, d(1, 3)))]],
  'total-200': [[flat(200)], [flat(199)]],
  'total-250': [[flat(250)], [flat(249)]],
  'total-300': [[flat(300)], [flat(299)]],
  'volley-100': [[game(100)], [game(99, 99)]],
  'volley-140': [[game(140)], [game(139)]],
  crescendo: [[game(10, 11, 12, 13)], [game(10, 11, 11, 13), game(10, 11, 12)]],
  metronome: [repeat(5, flat(150)), [...repeat(4, flat(150)), flat(149), ...repeat(4, flat(150))]],
  'swiss-clock': [repeat(10, flat(150)), [...repeat(9, flat(150)), flat(149), flat(150)]],
  cruise: [repeat(3, flat(200)), [flat(200), flat(200), flat(199), flat(200)]],
  'clean-3': [
    repeat(3, session(repeat(12, d(1)))),
    [...repeat(2, session(repeat(12, d(1)))), session([...repeat(11, d(1)), miss])],
  ],
  'clean-50': [repeat(50, session(repeat(12, d(1)))), repeat(49, session(repeat(12, d(1))))],
  'carbon-copy': [[game(40, 45, 42, 44)], [game(40, 46, 42, 44), game(40, 40)]],
  'no-waste': [[game(50, 60, 70, 50)], [game(49, 60, 70, 50)]],
  'day-of-grace': [
    [...repeat(10, flat(100)), flat(200)],
    [...repeat(9, flat(100)), flat(200), flat(100), flat(199)],
  ],
  'new-peak': [
    [...repeat(10, flat(100)), flat(101)],
    [...repeat(9, flat(100)), flat(101), flat(101)],
  ],
  'ever-higher': [
    [...repeat(50, flat(100)), flat(101)],
    [...repeat(49, flat(100)), flat(101), flat(101)],
  ],
  'in-form': [
    [...repeat(10, flat(100)), ...repeat(5, flat(110))],
    [...repeat(10, flat(100)), ...repeat(4, flat(110)), flat(90), flat(110)],
  ],
  'new-level': [
    [...repeat(10, flat(100)), ...repeat(10, flat(140))],
    [...repeat(10, flat(100)), ...repeat(9, flat(140)), flat(139)],
  ],
  regular: [repeat(10, flat(100)), repeat(9, flat(100))],
  marathon: [repeat(50, flat(100)), repeat(49, flat(100))],
  'secret-33': [[game(33)], [game(32), game(34)]],
  'secret-three': [[game(3)], [game(4)]],
  'secret-mirror': [[flat(141)], [flat(142), flat(99), flat(77)]],
  'secret-roller-coaster': [[game(90, 20, 50, 50)], [game(90, 21, 50, 50), game(89, 20, 50, 50)]],
  'secret-tentacles': [[session([d(8), miss, miss, d(8, 2)])], [session([d(8)]), session([d(8)])]],
  'secret-under-control': [
    [session([d(16), d(16, 2), miss, d(16)])],
    [session([d(16), d(16)]), session([d(16)])],
  ],
  'secret-copy-paste': [
    [flat(123), flat(123)],
    [flat(123), flat(124), flat(123)],
  ],
  'secret-slow-180': [[flat(180)], [flat(179), flat(181)]],
  'twin-triples': [
    [session([d(19, 3), d(5), d(19, 3)])],
    [session([d(19, 3), d(19, 2), d(18, 3)]), session([miss, miss, d(7, 3), d(7, 3)])],
  ],
  'centre-50': [[session(repeat(50, d(25)))], [session(repeat(49, d(25)))]],
  'doubles-100': [[session(repeat(100, d(1, 2)))], [session([...repeat(99, d(1, 2)), d(25, 2)])]],
  'wide-fan': [
    [session([...Array.from({ length: 11 }, (_, i) => d(i + 1)), d(25)])],
    [session([...Array.from({ length: 11 }, (_, i) => d(i + 1)), miss]), session([d(12)])],
  ],
  'points-10000': [repeat(50, flat(200)), [...repeat(49, flat(200)), flat(199)]],
  'volleys-100': [repeat(5, game(100, 100)), [...repeat(4, game(100, 100)), game(100, 99)]],
  'double-100': [[game(100, 20, 101)], [game(100, 99), game(100)]],
  'darts-50': [
    [session(repeat(30, d(1))), session(repeat(20, d(1)))],
    [session(repeat(30, d(1))), session([...repeat(19, d(1)), miss, d(1)])],
  ],
  'clean-5': [
    repeat(5, session(repeat(12, d(1)))),
    [...repeat(4, session(repeat(12, d(1)))), session([...repeat(11, d(1)), miss])],
  ],
  rebound: [
    [flat(100), flat(200)],
    [flat(100), flat(199), flat(250)],
  ],
  'rise-5': [[100, 101, 102, 103, 104].map(flat), [100, 101, 102, 103, 103, 104].map(flat)],
  'challenges-100': [repeat(100, flat(100)), repeat(99, flat(100))],
  'secret-66': [[game(66)], [game(65), game(67)]],
  'secret-7': [[game(7)], [game(6), game(8)]],
  'secret-slide': [[game(40, 30, 20, 10)], [game(40, 30, 30, 10), game(40, 30, 20)]],
  'secret-encore': [[game(20, 45, 45)], [game(45, 20, 45), game(0, 0), game(45), game(45)]],
  'secret-train': [
    [session([d(8, 3), d(7), d(9, 2)])],
    [session([miss, d(1), d(2)]), session([d(7), d(8), d(10)]), session([d(7), d(8), d(8)])],
  ],
  'secret-123': [[flat(123)], [flat(122), flat(124)]],
  'wall-100': [[session(repeat(100, miss))], [session([...repeat(99, miss), d(1)])]],
  'neighbours-100': [
    [session([...repeat(50, d(1)), ...repeat(50, d(5, 3))])],
    [session([...repeat(99, d(1)), d(20)])],
  ],
  'no-20': [
    [session(repeat(12, d(19)))],
    [session([...repeat(11, d(19)), d(20)]), session(repeat(9, d(19)))],
  ],
  overconfident: [
    [session([d(20, 3), d(19, 3), miss])],
    [session([d(20, 3), miss, d(19, 3)]), session([d(20, 3), d(19, 3), d(1)])],
  ],
  'lift-down': [
    [flat(200), flat(100)],
    [flat(200), flat(101), flat(50)],
  ],
  'back-to-earth': [
    [...repeat(10, flat(100)), flat(200), flat(90)],
    [...repeat(10, flat(100)), flat(200), flat(150), flat(90)],
  ],
  'secret-colander': [
    [session([...repeat(6, miss), ...repeat(6, d(1))])],
    [session([...repeat(5, miss), ...repeat(7, d(1))]), session([miss])],
  ],
  'secret-tip': [
    [session([d(1), d(3), d(5)])],
    [session([d(1), d(4), d(5)]), session([miss, d(1), d(5)])],
  ],
  'secret-false-start': [
    [session([miss, ...repeat(11, d(1))])],
    [session([d(1), ...repeat(11, miss)]), session([miss, d(1), d(1)])],
  ],
  'secret-basic': [
    [session([miss, d(25), ...repeat(10, d(20))])],
    [session([...repeat(11, d(20)), d(1, 2)]), session(repeat(9, d(20)))],
  ],
  'secret-golf': [[game(20, 20, 20, 19)], [game(20, 20, 20, 20), game(20, 20, 20)]],
}

describe('trophées des défis', () => {
  for (const [id, [won, short]] of Object.entries(CHALLENGE_CASES)) {
    it(`${id} : au seuil, pas juste avant`, () => {
      expect(badge(won, id).earned).toBe(true)
      expect(badge(short, id).earned).toBe(false)
    })
  }

  it('Introuvable accepte 404, et 204 depuis la deuxième série', () => {
    expect(badge([flat(204)], 'secret-404').earned).toBe(true)
    const between = { ...flat(204), created_at: '2026-12-28T10:00:00Z' }
    expect(badge([between], 'secret-404').earned).toBe(false)
    expect(badge([{ ...between, total: 404 }], 'secret-404').earned).toBe(true)
  })

  it('les secrets de la deuxième série ignorent les parties d’avant leur mise en ligne', () => {
    const before = new Date(Date.parse(MORE_SECRETS_SINCE) - 1000).toISOString()
    expect(badge([{ ...game(33), created_at: before }], 'secret-33').earned).toBe(false)
    expect(badge([{ ...game(33), created_at: MORE_SECRETS_SINCE }], 'secret-33').earned).toBe(true)
  })
})

it('les secrets de la troisième série ignorent les parties d’avant leur mise en ligne', () => {
  const before = new Date(Date.parse(THIRD_SECRETS_SINCE) - 1000).toISOString()
  expect(badge([{ ...game(66), created_at: before }], 'secret-66').earned).toBe(false)
  expect(badge([{ ...game(66), created_at: THIRD_SECRETS_SINCE }], 'secret-66').earned).toBe(true)
})

it('les secrets de la quatrième série ignorent les parties d’avant leur mise en ligne', () => {
  const before = new Date(Date.parse(FOURTH_SECRETS_SINCE) - 1000).toISOString()
  const poor = game(10, 10, 10, 10)
  expect(badge([{ ...poor, created_at: before }], 'secret-golf').earned).toBe(false)
  expect(badge([{ ...poor, created_at: FOURTH_SECRETS_SINCE }], 'secret-golf').earned).toBe(true)
})

// ---------- Parties à plusieurs ----------

let matches = 0
const at = (minute: number) => new Date(Date.UTC(2027, 0, 11, 12, minute)).toISOString()
interface Line {
  darts?: Dart[]
  total?: number
  won?: boolean
}
/** Une partie : « moi » d'abord, puis les adversaires a, b, c… */
const match = (
  lines: Line[],
  { mode = 'volees', on = at(matches) }: { mode?: PlayedGame['mode']; on?: string } = {},
  names = ['moi', 'a', 'b', 'c', 'd', 'e', 'f'],
): PlayedGame[] => {
  const id = `m${matches++}`
  return lines.map(({ darts = [], total, won }, i) => ({
    player_id: names[i],
    match_id: id,
    mode,
    darts,
    total: total ?? darts.reduce((sum, x) => sum + x.sector * x.mult, 0),
    won: won ?? null,
    powers: null,
    created_at: on,
  }))
}
const line = (...scores: number[]): Line => ({ darts: scores.flatMap(hand) })
const totalsOf = (...totals: number[]): Line[] => totals.map((total) => ({ total }))
const inLeague = (id: string, games: PlayedGame[], life: Partial<LeagueLife> = {}) =>
  computeBadges([], { playerId: 'moi', games, tournaments: [], ...life }).find((b) => b.id === id)!
    .earned
const win = () => match(totalsOf(100, 90))
const loss = () => match(totalsOf(90, 100))
const times = (n: number, make: () => PlayedGame[]) => Array.from({ length: n }, make).flat()
const turnGame = (mode: PlayedGame['mode'], won: boolean, total = 10) =>
  match(
    [
      { total, won },
      { total: 5, won: !won },
    ],
    { mode },
  )

describe('trophées de victoires et de duels', () => {
  it('Dix et Cinquante victoires', () => {
    expect(inLeague('wins-10', times(10, win))).toBe(true)
    expect(inLeague('wins-10', [...times(9, win), ...loss()])).toBe(false)
    expect(inLeague('wins-50', times(50, win))).toBe(true)
    expect(inLeague('wins-50', times(49, win))).toBe(false)
  })

  it('Quatre à la suite s’arrête à la première défaite, dans l’ordre des dates', () => {
    expect(inLeague('wins-in-a-row', times(4, win))).toBe(true)
    const broken = [...times(3, win), ...loss(), ...win()]
    expect(inLeague('wins-in-a-row', broken)).toBe(false)
    expect(inLeague('wins-in-a-row', [...broken].reverse())).toBe(false)
  })

  it('une partie seul ne compte pas comme une victoire', () => {
    expect(
      inLeague(
        'wins-10',
        times(10, () => match(totalsOf(100))),
      ),
    ).toBe(false)
    const solo = match([{ total: 50, won: true }], { mode: 'shanghai' })
    expect(inLeague('shanghai-win', solo)).toBe(false)
  })

  it('Hold-up et Remontada se jouent à la dernière volée', () => {
    const small = match([line(20, 20, 20, 100), line(30, 30, 30, 30)])
    expect(inLeague('hold-up', small)).toBe(true)
    expect(inLeague('comeback', small)).toBe(false)
    const big = match([line(20, 20, 20, 100), line(40, 40, 30, 30)])
    expect(inLeague('comeback', big)).toBe(true)
    const level = match([line(30, 30, 30, 100), line(30, 30, 30, 30)])
    expect(inLeague('hold-up', level)).toBe(false)
  })

  it('Outsider exige d’être mené après chacune des trois premières volées', () => {
    const rival = line(30, 30, 30, 30)
    expect(inLeague('outsider', match([line(20, 20, 20, 100), rival]))).toBe(true)
    expect(inLeague('outsider', match([line(30, 20, 20, 100), rival]))).toBe(false)
    expect(inLeague('outsider', match([line(20, 60, 1, 100), rival]))).toBe(false)
    expect(inLeague('outsider', match([line(20, 20, 20, 20), rival]))).toBe(false)
  })

  it('Victoire au sommet et Rouleau compresseur se lisent aux totaux', () => {
    expect(inLeague('win-300', match(totalsOf(300, 290)))).toBe(true)
    expect(inLeague('win-300', match(totalsOf(299, 290)))).toBe(false)
    expect(inLeague('win-300', match(totalsOf(300, 310)))).toBe(false)
    expect(inLeague('win-double', match(totalsOf(200, 100, 50)))).toBe(true)
    expect(inLeague('win-double', match(totalsOf(199, 100, 50)))).toBe(false)
  })

  it('Jour de gloire exige trois victoires le même jour', () => {
    const on = (day: number) => match(totalsOf(100, 90), { on: `2027-01-${day}T12:00:00Z` })
    expect(inLeague('wins-day', [...on(11), ...on(11), ...on(11)])).toBe(true)
    expect(inLeague('wins-day', [...on(11), ...on(11), ...on(12), ...loss()])).toBe(false)
  })

  it('De bout en bout exige d’être seul en tête après chaque volée, à quatre', () => {
    const others = [line(30, 30, 30, 30), line(20, 20, 20, 20), line(10, 10, 10, 10)]
    const lead = line(40, 30, 30, 30)
    expect(inLeague('wire-to-wire', match([lead, ...others]))).toBe(true)
    expect(inLeague('wire-to-wire', match([lead, ...others.slice(0, 2)]))).toBe(false)
    expect(inLeague('wire-to-wire', match([line(30, 60, 30, 30), ...others]))).toBe(false)
  })

  it('Photo-finish, Balade de santé et leurs revers se lisent à l’écart', () => {
    expect(inLeague('photo-finish', match(totalsOf(103, 100, 50)))).toBe(true)
    expect(inLeague('photo-finish', match(totalsOf(104, 100)))).toBe(false)
    expect(inLeague('photo-finish', match(totalsOf(100, 100)))).toBe(false)
    expect(inLeague('landslide', match(totalsOf(200, 100, 50)))).toBe(true)
    expect(inLeague('landslide', match(totalsOf(200, 101, 50)))).toBe(false)
    expect(inLeague('secret-unfair', match(totalsOf(97, 100)))).toBe(true)
    expect(inLeague('secret-unfair', match(totalsOf(96, 100)))).toBe(false)
    expect(inLeague('secret-unfair', match(totalsOf(100, 100)))).toBe(false)
    expect(inLeague('secret-tie', match(totalsOf(100, 100, 50)))).toBe(true)
    expect(inLeague('secret-tie', match(totalsOf(90, 100, 100)))).toBe(false)
    expect(inLeague('good-loser', match(totalsOf(200, 201)))).toBe(true)
    expect(inLeague('good-loser', match(totalsOf(199, 201)))).toBe(false)
  })

  it('Rouleau compressé, Victoire low cost et Tout ça pour ça se lisent à l’issue', () => {
    expect(inLeague('crushed', match(totalsOf(100, 200, 50)))).toBe(true)
    expect(inLeague('crushed', match(totalsOf(101, 200, 50)))).toBe(false)
    expect(inLeague('low-cost', match(totalsOf(129, 100)))).toBe(true)
    expect(inLeague('low-cost', match(totalsOf(130, 100)))).toBe(false)
    expect(inLeague('low-cost', match(totalsOf(129, 140)))).toBe(false)
    expect(inLeague('lost-100', match([line(100, 1), line(60, 60)]))).toBe(true)
    expect(inLeague('lost-100', match([line(99, 1), line(60, 60)]))).toBe(false)
    expect(inLeague('lost-100', match([line(100, 60), line(60, 60)]))).toBe(false)
  })

  it('Éternel second et Fermer la marche se jouent à trois joueurs ou plus', () => {
    const second = () => match(totalsOf(90, 100, 80))
    const last = () => match(totalsOf(80, 100, 90))
    expect(inLeague('second-10', times(10, second))).toBe(true)
    expect(inLeague('second-10', [...times(9, second), ...last(), ...loss()])).toBe(false)
    expect(inLeague('last-10', times(10, last))).toBe(true)
    expect(inLeague('last-10', [...times(9, last), ...second(), ...loss()])).toBe(false)
  })

  it('Portes ouvertes compte ceux qui l’ont battu, même sans gagner', () => {
    const versus = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        match(totalsOf(80, 90, 70), {}, ['moi', `x${i}`, 'z']),
      ).flat()
    expect(inLeague('open-doors', versus(10))).toBe(true)
    expect(inLeague('open-doors', versus(9))).toBe(false)
  })

  it('La main qui tremble exige cinq défaites en tête avant la dernière volée', () => {
    const choke = () => match([line(30, 30, 31, 1), line(30, 30, 30, 30)])
    const level = () => match([line(30, 30, 30, 1), line(30, 30, 30, 30)])
    expect(inLeague('shaky-hand', times(5, choke))).toBe(true)
    expect(inLeague('shaky-hand', [...times(4, choke), ...level()])).toBe(false)
  })

  it('Mauvaise journée et Traversée du désert comptent les défaites', () => {
    const lost = (day: number) => match(totalsOf(90, 100), { on: `2027-01-${day}T12:00:00Z` })
    const sameDay = times(4, () => lost(11))
    expect(inLeague('losses-day', [...sameDay, ...lost(11)])).toBe(true)
    expect(inLeague('losses-day', [...sameDay, ...lost(12)])).toBe(false)
    expect(inLeague('desert', times(10, loss))).toBe(true)
    expect(inLeague('desert', [...times(9, loss), ...win(), ...loss()])).toBe(false)
  })

  it('Le mot de la fin : dernière fléchette au mur et 20 points de retard au plus', () => {
    const mine = (last: Dart): Line => ({ darts: [...repeat(11, d(10)), last] })
    const secret = (last: Dart, rival: number) =>
      inLeague('secret-last-word', match([mine(last), { total: rival }]))
    expect(secret(miss, 130)).toBe(true)
    expect(secret(miss, 131)).toBe(false)
    expect(secret(d(1), 130)).toBe(false)
    expect(secret(miss, 100)).toBe(false)
  })

  it('Grande tablée exige six joueurs', () => {
    expect(inLeague('big-table', match(totalsOf(100, 1, 2, 3, 4, 5)))).toBe(true)
    expect(inLeague('big-table', match(totalsOf(100, 1, 2, 3, 4)))).toBe(false)
  })

  it('Tableau de chasse compte les joueurs battus, même sans gagner', () => {
    const versus = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        match(totalsOf(100, 90, 200), {}, ['moi', `x${i}`, 'z']),
      ).flat()
    expect(inLeague('trophy-hunt', versus(10))).toBe(true)
    expect(inLeague('trophy-hunt', versus(9))).toBe(false)
  })

  it('Revanche exige trois défaites de suite en duel contre le même joueur', () => {
    expect(inLeague('revenge', [...times(3, loss), ...win()])).toBe(true)
    expect(inLeague('revenge', [...times(2, loss), ...win()])).toBe(false)
    const elsewhere = match(totalsOf(100, 90), {}, ['moi', 'b'])
    expect(inLeague('revenge', [...times(3, loss), ...elsewhere])).toBe(false)
  })

  /** Un duel par lettre contre ce joueur : V gagné, D perdu, dans l'ordre. */
  const duels = (opponent: string, results: string) =>
    [...results].flatMap((r) =>
      match(r === 'V' ? totalsOf(100, 90) : totalsOf(90, 100), {}, ['moi', opponent]),
    )
  const wins = (n: number) => 'V'.repeat(n)

  it('Duelliste additionne les duels gagnés', () => {
    expect(inLeague('duels-10', [...duels('a', `${wins(6)}DDD`), ...duels('b', wins(4))])).toBe(
      true,
    )
    expect(inLeague('duels-10', [...duels('a', `${wins(6)}DDD`), ...duels('b', wins(3))])).toBe(
      false,
    )
  })

  it('Bête noire exige les victoires contre un même adversaire', () => {
    expect(inLeague('nemesis', duels('a', `${wins(NEMESIS_WINS)}DDD`))).toBe(true)
    const split = [...duels('a', wins(NEMESIS_WINS - 1)), ...duels('b', wins(5))]
    expect(inLeague('nemesis', split)).toBe(false)
  })

  it('Punching-ball exige les défaites contre un même adversaire', () => {
    expect(inLeague('punching-ball', duels('a', 'DDVDDD'))).toBe(true)
    expect(inLeague('punching-ball', [...duels('a', 'DDDD'), ...duels('b', 'DD')])).toBe(false)
  })

  it('Intouchable exige de mener partout, contre au moins deux adversaires', () => {
    expect(inLeague('untouchable', duels('a', 'VVV'))).toBe(false)
    expect(inLeague('untouchable', [...duels('a', 'DVV'), ...duels('b', 'DV')])).toBe(false)
    expect(inLeague('untouchable', [...duels('a', 'DVV'), ...duels('b', 'DVV')])).toBe(true)
  })

  it('Intouchable reste acquis après un duel perdu', () => {
    const once = [...duels('a', 'V'), ...duels('b', 'V')]
    expect(inLeague('untouchable', [...once, ...duels('b', 'DDD')])).toBe(true)
  })
})

describe('trophées des autres jeux', () => {
  it('se gagnent au drapeau de victoire de chaque jeu', () => {
    for (const [id, mode, n] of [
      ['fletanque-win', 'fletanque', 1],
      ['fletanque-3-wins', 'fletanque', 3],
      ['shanghai-win', 'shanghai', 1],
      ['shanghai-3-wins', 'shanghai', 3],
      ['cricket-win', 'cricket', 1],
      ['killer-win', 'killer', 1],
    ] as const) {
      expect(
        inLeague(
          id,
          times(n, () => turnGame(mode, true)),
        ),
      ).toBe(true)
      const short = [...times(n - 1, () => turnGame(mode, true)), ...turnGame(mode, false)]
      expect(inLeague(id, short)).toBe(false)
    }
  })

  it('Pleins pouvoirs ne compte que le défi à pouvoirs', () => {
    const powered = win().map((game) => ({ ...game, powers: [] as never }))
    expect(inLeague('powers-win', powered)).toBe(true)
    expect(inLeague('powers-win', win())).toBe(false)
  })

  it('Cent à Shanghai se lit au score', () => {
    expect(inLeague('shanghai-100', turnGame('shanghai', false, 100))).toBe(true)
    expect(inLeague('shanghai-100', turnGame('shanghai', true, 99))).toBe(false)
    expect(inLeague('shanghai-100', turnGame('cricket', true, 100))).toBe(false)
  })

  it('Touche-à-tout compte les jeux joués, Polyvalent les jeux gagnés', () => {
    const three = [...win(), ...turnGame('killer', true), ...turnGame('cricket', true)]
    const mixed = [...win(), ...turnGame('killer', true), ...turnGame('cricket', false)]
    expect(inLeague('games-3-wins', three)).toBe(true)
    expect(inLeague('games-3-wins', mixed)).toBe(false)
    expect(inLeague('games-4', three)).toBe(false)
    expect(inLeague('games-4', [...mixed, ...turnGame('shanghai', false)])).toBe(true)
  })
})

describe('trophées d’assiduité', () => {
  const DAY = 86_400_000
  /** Une partie seul, `offset` jours après le lundi 4 janvier 2027 à midi. */
  const on = (offset: number) =>
    match([{ total: 1 }], { on: new Date(Date.UTC(2027, 0, 4, 11) + offset * DAY).toISOString() })
  const days = (n: number, step = 1) => Array.from({ length: n }, (_, i) => on(i * step)).flat()

  it('comptent les parties, les jours et les mois', () => {
    expect(
      inLeague(
        'games-100',
        times(100, () => on(0)),
      ),
    ).toBe(true)
    expect(
      inLeague(
        'games-100',
        times(99, () => on(0)),
      ),
    ).toBe(false)
    expect(
      inLeague(
        'games-200',
        times(200, () => on(0)),
      ),
    ).toBe(true)
    expect(
      inLeague(
        'games-200',
        times(199, () => on(0)),
      ),
    ).toBe(false)
    expect(inLeague('days-20', days(20))).toBe(true)
    expect(inLeague('days-20', [...days(19), ...on(0)])).toBe(false)
    expect(inLeague('days-50', days(50))).toBe(true)
    expect(inLeague('days-50', days(49))).toBe(false)
    expect(inLeague('months-6', days(6, 31))).toBe(true)
    expect(inLeague('months-6', days(5, 31))).toBe(false)
    expect(
      inLeague(
        'marathon-day',
        times(7, () => on(0)),
      ),
    ).toBe(true)
    expect(inLeague('marathon-day', [...times(6, () => on(0)), ...on(1)])).toBe(false)
  })

  it('suivent les semaines, du lundi au dimanche', () => {
    expect(inLeague('full-week', days(5))).toBe(true)
    // Quatre jours, puis le lundi suivant.
    expect(inLeague('full-week', [...days(4), ...on(0), ...on(7)])).toBe(false)
    expect(inLeague('weeks-10', days(10, 7))).toBe(true)
    expect(inLeague('weeks-10', [...days(9, 7), ...on(70)])).toBe(false)
  })

  it('lisent l’heure de Paris', () => {
    const played = (iso: string) => match([{ total: 1 }], { on: iso })
    expect(inLeague('secret-early-bird', played('2027-01-11T07:59:00Z'))).toBe(true)
    expect(inLeague('secret-early-bird', played('2027-01-11T08:00:00Z'))).toBe(false)
    expect(inLeague('secret-early-bird', played('2027-07-12T07:00:00Z'))).toBe(false)
  })

  it('Monument compte 300 parties', () => {
    const played = times(300, () => on(0))
    expect(inLeague('games-300', played)).toBe(true)
    expect(inLeague('games-300', played.slice(1))).toBe(false)
  })

  it('Pause déjeuner va de midi à 14 h, à Paris', () => {
    const played = (n: number, iso: string) => times(n, () => match([{ total: 1 }], { on: iso }))
    const noon = played(9, '2027-01-11T11:00:00Z')
    expect(inLeague('lunch-10', [...noon, ...played(1, '2027-01-11T12:59:00Z')])).toBe(true)
    expect(inLeague('lunch-10', [...noon, ...played(1, '2027-01-11T13:00:00Z')])).toBe(false)
    expect(inLeague('lunch-10', [...noon, ...played(1, '2027-01-11T10:59:00Z')])).toBe(false)
  })

  it('Kilomètre 21 : 21 parties dans le même mois', () => {
    expect(
      inLeague(
        'secret-km-21',
        times(21, () => on(0)),
      ),
    ).toBe(true)
    expect(inLeague('secret-km-21', [...times(20, () => on(0)), ...on(31)])).toBe(false)
  })
})

describe('trophées de tournoi', () => {
  const def: TournamentDef = {
    id: 't',
    mode: 'volees',
    pools: [['a', 'b', 'c', 'd']],
    forfeits: [],
    tiebreaks: {},
  }
  const played = (slot: string, a: string, b: string): TournamentSession[] =>
    [a, b].map((player_id, i) => ({
      player_id,
      total: 200 - i,
      won: null,
      tournament_slot: slot,
      created_at: '2027-01-11T12:00:00Z',
    }))
  const pool = [
    ['a', 'b'],
    ['a', 'c'],
    ['a', 'd'],
    ['b', 'c'],
    ['b', 'd'],
    ['c', 'd'],
  ].flatMap(([x, y]) => played(poolSlot(0, x, y), x, y))
  const earnedBy = (playerId: string, sessions: TournamentSession[]) =>
    computeBadges([], { playerId, games: [], tournaments: [{ def, sessions }] })
      .filter((b) => b.earned)
      .map((b) => b.id)

  it('suivent le parcours, de la première rencontre au titre', () => {
    const all = [...pool, ...played(bracketSlot(1, 0), 'a', 'b')]
    expect(earnedBy('a', all)).toEqual([
      'tournament-in',
      'tournament-bracket',
      'tournament-final',
      'tournament-win',
    ])
    expect(earnedBy('b', all)).toEqual(['tournament-in', 'tournament-bracket', 'tournament-final'])
    expect(earnedBy('c', all)).toEqual(['tournament-in'])
    expect(earnedBy('a', pool.slice(0, 2))).toEqual(['tournament-in'])
    expect(earnedBy('a', [])).toEqual([])
  })
})

it('chaque trophée a un identifiant, un nom et une famille à lui', () => {
  const badges = computeBadges([])
  expect(new Set(badges.map((b) => b.id)).size).toBe(badges.length)
  expect(new Set(badges.map((b) => b.label)).size).toBe(badges.length)
  expect(new Set(badges.map((b) => b.icon)).size).toBe(badges.length)
  for (const { id } of FAMILIES) expect(badges.some((b) => b.family === id)).toBe(true)
  expect(badges.every((b) => Boolean(b.secret) === (b.family === 'secrets'))).toBe(true)
})
