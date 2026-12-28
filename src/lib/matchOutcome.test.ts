import { describe, expect, it } from 'vitest'
import type { Side } from './fletanque'
import { gameBreakdown } from './gameBreakdown'
import { headToHead } from './headToHead'
import { matchSheet, matchTitle, outcomeOf, resultFor } from './matchOutcome'
import type { GameMode, SessionStatRow } from './useLeague'

type Row = Pick<
  SessionStatRow,
  'player_id' | 'match_id' | 'mode' | 'total' | 'won' | 'powers' | 'fletanque'
>

const row = (
  player_id: string,
  mode: GameMode,
  total: number,
  won: boolean | null = null,
  team: Side | null = null,
): Row => ({
  player_id,
  match_id: 'm',
  mode,
  total,
  won,
  powers: null,
  fletanque: team === null ? null : { team, menes: [], thrown: 0 },
})

/** Une partie, son titre, et ce qu'elle donne à chacun dans l'ordre des lignes. */
const CASES: { cas: string; rows: Row[]; titre: string; bilan: number[] }[] = [
  {
    cas: 'défi gagné',
    rows: [row('A', 'volees', 150), row('B', 'volees', 180)],
    titre: 'Victoire de B',
    bilan: [-1, 1],
  },
  {
    cas: 'défi à égalité',
    rows: [row('A', 'volees', 180), row('B', 'volees', 180)],
    titre: 'Égalité entre A et B',
    bilan: [0, 0],
  },
  {
    cas: 'défi à trois ex æquo devant un quatrième',
    rows: [
      row('A', 'volees', 180),
      row('B', 'volees', 90),
      row('C', 'volees', 180),
      row('D', 'volees', 180),
    ],
    titre: 'Égalité entre A, C et D',
    bilan: [0, -1, 0, 0],
  },
  {
    cas: 'égalité derrière un vainqueur',
    rows: [row('A', 'volees', 200), row('B', 'volees', 90), row('C', 'volees', 90)],
    titre: 'Victoire de A',
    bilan: [1, -1, -1],
  },
  {
    cas: 'défi seul',
    rows: [row('A', 'volees', 180)],
    titre: 'Partie solo de A',
    bilan: [0],
  },
  {
    cas: '301 gagné',
    rows: [row('A', '301', 240, false), row('B', '301', 301, true)],
    titre: '301 — Victoire de B',
    bilan: [-1, 1],
  },
  {
    cas: '301 fini seul',
    rows: [row('A', '301', 301, true)],
    titre: '301 — Victoire de A',
    bilan: [1],
  },
  {
    cas: 'partie abandonnée, même à totaux inégaux',
    rows: [row('A', '301', 240, false), row('B', '301', 100, false)],
    titre: '301 — Partie abandonnée',
    bilan: [0, 0],
  },
  {
    cas: 'vainqueur désigné avec moins de points',
    rows: [row('A', 'shanghai', 90, false), row('B', 'shanghai', 30, true)],
    titre: 'Shanghai — Victoire de B',
    bilan: [-1, 1],
  },
  {
    cas: 'deux vainqueurs désignés',
    rows: [row('A', 'shanghai', 90, true), row('B', 'shanghai', 90, true)],
    titre: 'Shanghai — Égalité entre A et B',
    bilan: [0, 0],
  },
  {
    cas: 'flétanque : l’équipe gagne ensemble',
    rows: [
      row('A', 'fletanque', 3, false, 0),
      row('B', 'fletanque', 3, false, 0),
      row('C', 'fletanque', 5, true, 1),
      row('D', 'fletanque', 5, true, 1),
    ],
    titre: 'Flétanque — Victoire de C & D',
    bilan: [-1, -1, 1, 1],
  },
]

describe('issue d’une partie', () => {
  it.each(CASES)('$cas', ({ rows, titre, bilan }) => {
    const sheet = matchSheet(rows)
    expect(matchTitle(sheet, (s) => s.player_id)).toBe(titre)
    expect(rows.map((mine) => resultFor(mine, rows))).toEqual(bilan)
    // Un trophée au plus, et jamais quand personne n'a gagné.
    expect(sheet.sides.filter((side) => side.won)).toHaveLength(titre.includes('Victoire') ? 1 : 0)
  })

  it.each(CASES.filter(({ rows }) => rows.length > 1))(
    '$cas : même bilan au profil',
    ({ rows, bilan }) => {
      rows.forEach((mine, i) => {
        const [line] = gameBreakdown(rows, mine.player_id)
        expect([line.wins, line.draws, line.losses]).toEqual([
          Number(bilan[i] === 1),
          Number(bilan[i] === 0),
          Number(bilan[i] === -1),
        ])
      })
    },
  )

  it.each(CASES.filter(({ rows }) => rows.length === 2))(
    '$cas : même face-à-face',
    ({ rows, bilan }) => {
      const duel = headToHead(rows, 'A', 'B').get('all')
      expect((duel?.wins ?? 0) - (duel?.losses ?? 0)).toBe(bilan[0])
    },
  )

  it('ne se trompe pas sur une partie vide', () => {
    expect(outcomeOf([])).toEqual({ leaders: [], tie: false })
  })
})

describe('matchSheet', () => {
  it('met les vainqueurs d’abord, puis les plus gros totaux', () => {
    const rows = [
      row('A', 'shanghai', 90, false),
      row('B', 'shanghai', 30, true),
      row('C', 'shanghai', 120, false),
    ]
    expect(matchSheet(rows).sides.map((s) => s.sessions[0].player_id)).toEqual(['B', 'C', 'A'])
  })

  it('écrit le score dans l’unité du jeu', () => {
    const scores = (rows: Row[]) => matchSheet(rows).sides.map((s) => s.score)
    expect(scores([row('A', '301', 240, false), row('B', '301', 301, true)])).toEqual([
      '301',
      'reste 61',
    ])
    expect(scores([row('A', 'killer', 0, false), row('B', 'killer', 2, true)])).toEqual([
      'survivant',
      'éliminé',
    ])
  })
})
