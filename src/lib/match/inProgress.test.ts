import { describe, expect, it } from 'vitest'
import type { Side } from '../fletanque'
import type { Ghost } from '../ghost'
import type { PowerId } from '../powers'
import type { Dart, Mult } from '../scoring'
import {
  type Change,
  type MatchInProgress,
  type MatchOptions,
  markEgg,
  openingOf,
  parseMatch,
  play,
  readMatch,
  rematch,
  startMatch,
  toEntries,
  toLive,
  undo,
} from './inProgress'
import type { PlayEvent } from './types'

const dart = (sector: number, mult: Mult = 1): Dart => ({ sector, mult })
const S = (sector: number) => dart(sector)
const D = (sector: number) => dart(sector, 2)
const T = (sector: number) => dart(sector, 3)
const MISS = dart(0)
const times = (n: number, ...darts: Dart[]) => Array.from({ length: n }, () => darts).flat()
const mene = (holder: Side | null, points: number): PlayEvent => ({ kind: 'mene', holder, points })

function start(options: MatchOptions): MatchInProgress {
  const match = startMatch(options)
  if (match === null) throw new Error('partie refusée')
  return match
}

/** Joue une suite d'événements ; rend la partie et ce que le dernier a changé. */
function run(match: MatchInProgress, ...events: (Dart | PlayEvent)[]) {
  let current = match
  let change: Change | null = null
  for (const event of events) {
    const result = play(current, 'kind' in event ? event : { kind: 'dart', dart: event })
    if (!result.ok) throw new Error(result.reason)
    current = result.next
    change = result.change
  }
  return { match: current, change: change as Change, view: readMatch(current) }
}

const totals = (match: MatchInProgress) => readMatch(match).lines.map((line) => line.total)
const winners = (match: MatchInProgress) =>
  readMatch(match).standings.flatMap((line) => (line.won ? [line.players] : []))

const challenge = (order = ['ana', 'bob']) => start({ game: 'volees', order })
const game301 = (order = ['ana', 'bob']) => start({ game: '301', order })
const fletanque = (opener: Side = 0) =>
  start({
    game: 'fletanque',
    order: ['ana', 'bob', 'cleo', 'dan'],
    keepTeams: true,
    draw: { opener },
  })
const withPowers = (powers: PowerId[], order = ['ana', 'bob']) =>
  start({ game: 'volees', order, powers: true, draw: { powers } })
const killer = () =>
  start({ game: 'killer', order: ['ana', 'bob', 'cleo'], draw: { numbers: [5, 6, 7] } })
const shanghai = (order = ['ana', 'bob']) =>
  start({ game: 'shanghai', order, draw: { targets: [9, 2, 3, 4, 5, 6, 7] } })

/** Une partie de chaque jeu, menée à son terme. */
const FINISHED: Record<string, () => MatchInProgress> = {
  défi: () => run(challenge(), ...times(4, S(20), S(20), S(20), S(1), S(1), S(1))).match,
  '301': () =>
    run(
      game301(),
      ...times(3, MISS),
      T(20),
      T(20),
      T(20),
      ...times(3, MISS),
      T(20),
      S(20),
      S(20),
      ...times(3, MISS),
      S(20),
      S(1),
    ).match,
  pouvoirs: () =>
    run(withPowers(['bug', 'motion']), ...times(4, S(20), S(20), S(20), S(1), S(1), S(1))).match,
  flétanque: () => run(fletanque(), mene(0, 3), mene(1, 1), mene(0, 2)).match,
  cricket: () => run(start({ game: 'cricket', order: ['ana', 'bob'] }), ...times(120, MISS)).match,
  clock: () =>
    run(
      start({ game: 'clock', order: ['ana'] }),
      ...Array.from({ length: 20 }, (_, i) => S(i + 1)),
      S(25),
    ).match,
  killer: () => run(killer(), D(5), D(6), D(7)).match,
  shanghai: () => run(shanghai(), S(9), D(9), T(9)).match,
}

describe('dans tous les jeux', () => {
  it.each(Object.entries(FINISHED))('%s : la partie finie n’accepte plus rien', (_, finish) => {
    const match = finish()
    expect(readMatch(match).finished).toBe(true)
    const event = match.game === 'fletanque' ? mene(0, 1) : { kind: 'dart' as const, dart: S(1) }
    expect(play(match, event)).toEqual({ ok: false, reason: 'La partie est terminée.' })
  })

  it.each(Object.entries(FINISHED))('%s : on annule même le dernier coup', (_, finish) => {
    const match = finish()
    const corrected = undo(match)
    expect(readMatch(corrected).finished).toBe(false)
    expect(winners(corrected)).toEqual([])
    expect(readMatch(run(corrected, match.journal[match.journal.length - 1]).match)).toEqual(
      readMatch(match),
    )
  })

  it.each(Object.entries(FINISHED))('%s : annuler rejoue le film à l’envers', (_, finish) => {
    let match = finish()
    const fresh = { ...match, journal: [] }
    while (match.journal.length > 0) {
      const expected = run(fresh, ...match.journal.slice(0, -1))
      match = undo(match)
      expect(readMatch(match)).toEqual(expected.view)
    }
    expect(readMatch(match).canUndo).toBe(false)
    expect(undo(match)).toEqual(match)
  })

  it.each(Object.entries(FINISHED))('%s : survit à un rechargement', (_, finish) => {
    const match = markEgg(undo(finish()), 'chapeau')
    expect(parseMatch(JSON.stringify(match))).toEqual(match)
  })

  it.each(Object.entries(FINISHED))('%s : la revanche repart de zéro', (_, finish) => {
    const match = finish()
    const next = rematch(markEgg(match, 'chapeau'))
    expect(next.id).not.toBe(match.id)
    expect(next.game).toBe(match.game)
    expect(next.draw.powers === undefined).toBe(match.draw.powers === undefined)
    expect(next.eggs).toEqual([])
    expect(readMatch(next)).toMatchObject({ canUndo: false, finished: false })
    expect([...next.order].sort()).toEqual([...match.order].sort())
  })

  it('refuse une action étrangère au jeu', () => {
    expect(play(fletanque(), { kind: 'dart', dart: S(20) }).ok).toBe(false)
    expect(play(challenge(), mene(0, 2)).ok).toBe(false)
    expect(play(game301(), { kind: 'power', power: 'bug', actor: 0 }).ok).toBe(false)
  })

  it('ne touche pas à la partie qu’on lui donne', () => {
    const match = challenge()
    run(match, S(20))
    expect(match.journal).toEqual([])
  })
})

describe('lancement', () => {
  it('exige le bon nombre de joueurs', () => {
    expect(startMatch({ game: 'volees', order: [] })).toBeNull()
    expect(startMatch({ game: 'fletanque', order: ['a', 'b', 'c'] })).toBeNull()
    expect(startMatch({ game: 'killer', order: ['a'] })).toBeNull()
  })

  it('tire les équipes de flétanque au sort, sans perdre personne', () => {
    const order = ['ana', 'bob', 'cleo', 'dan']
    const match = start({ game: 'fletanque', order })
    expect([...match.order].sort()).toEqual(order)
    expect([0, 1]).toContain(match.draw.opener)
  })

  it('révèle le tirage et ouvre la partie', () => {
    expect(openingOf(killer(), ['Ana', 'Bob', 'Cléo'])).toEqual({
      reveals: ['🎯 Ana a le 5', '🎯 Bob a le 6', '🎯 Cléo a le 7'],
      lead: 'Killer, c’est parti !',
    })
    expect(openingOf(shanghai(), ['Ana', 'Bob']).lead).toBe(
      'Shanghai, c’est parti ! Première manche : on vise le 9.',
    )
    expect(openingOf(fletanque(1), ['Ana', 'Bob', 'Cléo', 'Dan'])).toEqual({
      reveals: ['Équipe A : Ana & Bob', 'Équipe B : Cléo & Dan'],
      lead: 'Flétanque ! Premier à 5 points. L’équipe B ouvre la mène.',
    })
    expect(openingOf(withPowers(['bug', 'motion']), ['Ana', 'Bob']).reveals).toHaveLength(2)
  })
})

describe('défi 4 volées', () => {
  it('passe la main après trois fléchettes et garde la volée lisible', () => {
    const { view, change } = run(challenge(), S(20), T(20), S(5))
    expect(view).toMatchObject({
      thrower: 1,
      round: 0,
      roundLabel: 'Volée 1 sur 4',
      slots: [null, null, null],
      lastVolley: { player: 0, darts: [S(20), T(20), S(5)] },
    })
    expect(change).toMatchObject({
      actor: 0,
      closed: { player: 0, total: 85, before: 0, totals: [85, 0], previous: null, last: false },
      next: { player: 1, firstTurn: true, round: null, call: null },
    })
  })

  it('ne signale rien au milieu d’une volée', () => {
    expect(run(challenge(), S(20)).change).toMatchObject({ closed: null, next: null })
  })

  it('compare à la volée précédente et connaît la dernière', () => {
    const { change } = run(challenge(), ...times(21, S(1)), S(2), S(2), S(2))
    expect(change).toMatchObject({
      closed: { last: true, round: 3, before: 9, total: 6, previous: times(3, S(1)) },
      finished: true,
      next: null,
    })
  })

  it('laisse la dernière volée à l’écran une fois fini', () => {
    expect(readMatch(FINISHED.défi())).toMatchObject({
      thrower: 1,
      round: 3,
      slots: times(3, S(1)),
      lastVolley: { player: 0 },
    })
  })

  it('enregistre fléchettes et total, sans vainqueur déclaré', () => {
    expect(toEntries(FINISHED.défi())).toEqual([
      { playerId: 'ana', darts: times(12, S(20)), total: 240 },
      { playerId: 'bob', darts: times(12, S(1)), total: 12 },
    ])
  })

  it('garde le point d’impact des fléchettes', () => {
    const impact = { ...S(20), x: 12, y: 80 }
    expect(toEntries(run(challenge(), impact).match)[0].darts).toEqual([impact])
  })

  it('sacre les ex æquo, et personne quand on joue seul', () => {
    expect(winners(run(challenge(), ...times(24, S(5))).match)).toEqual([[0], [1]])
    expect(winners(run(challenge(['ana']), ...times(12, S(5))).match)).toEqual([])
  })
})

describe('fantôme', () => {
  const ghost: Ghost = {
    kind: 'record',
    playerId: 'ana',
    total: 120,
    challenger: 'ana',
    name: 'Ana',
    darts: times(12, S(10)),
    createdAt: '2026-11-02T12:00:00.000Z',
  }
  const haunted = () => start({ game: 'volees', order: ['ana'], ghost })

  it('ne hante qu’un défi classé, joué seul par celui qui l’a appelé', () => {
    expect(haunted().ghost).toEqual(ghost)
    expect(start({ game: 'volees', order: ['ana', 'bob'], ghost }).ghost).toBeNull()
    expect(start({ game: 'volees', order: ['bob'], ghost }).ghost).toBeNull()
    expect(start({ game: '301', order: ['ana'], ghost }).ghost).toBeNull()
    expect(start({ game: 'volees', order: ['ana'], powers: true, ghost }).ghost).toBeNull()
  })

  it('lance en même temps que le joueur', () => {
    const { view } = run(haunted(), S(20), S(20), S(20), S(1))
    expect(view.ghost).toEqual({
      volley: [S(10)],
      lastVolley: times(3, S(10)),
      total: 40,
      gap: 21,
    })
  })

  it('garde sa dernière volée en face de celle du joueur à la fin', () => {
    const { view } = run(haunted(), ...times(12, S(1)))
    expect(view.ghost).toMatchObject({ volley: times(3, S(10)), total: 120, gap: -108 })
  })

  it('peut gagner, mais ne s’enregistre jamais', () => {
    const { match, view } = run(haunted(), ...times(12, S(1)))
    expect(view.standings[0]).toMatchObject({ ghost: true, won: true, players: [] })
    expect(toEntries(match)).toHaveLength(1)
  })

  it('cède sa place au record qui vient de le battre', () => {
    const beaten = run(haunted(), ...times(12, S(11))).match
    expect(rematch(beaten).ghost).toMatchObject({
      total: 132,
      darts: times(12, S(11)),
      createdAt: beaten.startedAt,
    })
    expect(rematch(run(haunted(), ...times(12, S(1))).match).ghost).toEqual(ghost)
  })
})

describe('301', () => {
  const near = () =>
    run(game301(), ...times(3, T(20)), ...times(3, MISS), T(20), S(20), S(10)).match

  it('compte à rebours et souffle le finish', () => {
    const { view, change } = run(near(), ...times(3, MISS))
    expect(view.lines[0]).toMatchObject({ primary: '31', counter: 31, total: 270 })
    expect(view.checkout).not.toBeNull()
    expect(change.next?.call).toMatch(/^Il reste 31 : /)
  })

  it('annule la volée qui dépasse et passe la main', () => {
    const { match, view, change } = run(near(), ...times(3, MISS), S(20), S(20))
    expect(change).toMatchObject({
      closed: { busted: true, total: 0, before: 270, darts: [S(20), S(20)] },
      next: { player: 1, firstTurn: false },
    })
    expect(view).toMatchObject({ thrower: 1, lastVolley: { player: 0, darts: [S(20), S(20)] } })
    expect(totals(match)[0]).toBe(270)
  })

  it('revient dans une volée annulée, fléchette par fléchette', () => {
    const { match } = run(near(), ...times(3, MISS), S(20), S(20))
    const corrected = undo(match)
    expect(readMatch(corrected)).toMatchObject({ thrower: 0, slots: [S(20), null, null] })
    expect(run(corrected, S(11)).change).toMatchObject({ special: 'Finish !', finished: true })
  })

  it('revient dans la volée du joueur précédent', () => {
    const { match } = run(game301(), S(20), S(20), S(20))
    expect(readMatch(undo(match))).toMatchObject({ thrower: 0, slots: [S(20), S(20), null] })
  })

  it('enregistre des volées de trois, complétées par des ratés', () => {
    const { match } = run(near(), ...times(3, MISS), S(20), S(20), ...times(3, MISS), S(20), S(11))
    expect(toEntries(match)).toEqual([
      {
        playerId: 'ana',
        darts: [...times(3, T(20)), T(20), S(20), S(10), S(20), S(20), MISS, S(20), S(11), MISS],
        total: 301,
        won: true,
      },
      { playerId: 'bob', darts: times(9, MISS), total: 0, won: false },
    ])
    expect(readMatch(match).standings.map((line) => line.result)).toEqual([
      '301 franchi',
      'reste 301',
    ])
  })
})

describe('pouvoirs', () => {
  it('joue le pouvoir, puis le marque utilisé', () => {
    const match = withPowers(['bug', 'motion'])
    const thrown = run(match, S(20)).match
    expect(play(thrown, { kind: 'power', power: 'bug', actor: 0 })).toEqual({
      ok: false,
      reason: 'Valable juste après une fléchette adverse.',
    })
    expect(readMatch(thrown).powers?.[0]).toMatchObject({ used: false, power: 'bug' })
    expect(readMatch(thrown).powers?.[0].refusal).not.toBeNull()

    const played = run(thrown, S(20), S(20), T(20), { kind: 'power', power: 'bug', actor: 0 })
    expect(totals(played.match)).toEqual([60, 0])
    expect(played.change).toMatchObject({ actor: 0, closed: null, next: null })
    expect(played.view.powers?.[0].used).toBe(true)
  })

  it('rend le pouvoir quand on l’annule', () => {
    const { match } = run(withPowers(['bug', 'motion']), S(1), S(1), S(1), T(20), {
      kind: 'power',
      power: 'bug',
      actor: 0,
    })
    const back = undo(match)
    expect(totals(back)).toEqual([3, 60])
    expect(readMatch(back).powers?.[0].used).toBe(false)
  })

  it('montre la fléchette à relancer et annonce la volée enfin complète', () => {
    const { match, view } = run(withPowers(['controle', 'motion']), S(20), S(20), MISS, {
      kind: 'power',
      power: 'controle',
      actor: 0,
    })
    expect(view).toMatchObject({ thrower: 0, pendingSlot: 2, slots: [S(20), S(20), null] })
    expect(run(match, S(20)).change).toMatchObject({
      closed: { player: 0, total: 60, before: 0 },
      next: { player: 1, firstTurn: true },
    })
  })

  it('agrandit la volée à quatre fléchettes', () => {
    const { view } = run(withPowers(['tournee', 'motion']), {
      kind: 'power',
      power: 'tournee',
      actor: 0,
    })
    expect(view.slots).toHaveLength(4)
  })

  it('propose les déplacements et les pouvoirs à copier', () => {
    const { view } = run(withPowers(['virage', 'motion']), S(20), MISS, MISS, {
      kind: 'power',
      power: 'motion',
      actor: 1,
      outcome: 'normal',
    })
    expect(view.powers?.[0].shifts).toContainEqual({ slot: 0, from: S(20), dart: S(19) })
    expect(view.powers?.[0].copyable).toEqual(['motion'])
  })

  it('enregistre le pouvoir de chacun avec ses volées', () => {
    expect(toEntries(FINISHED.pouvoirs())[0]).toEqual({
      playerId: 'ana',
      darts: times(12, S(20)),
      total: 240,
      powers: { power: 'bug', used: false, bonus: 0, volleySizes: [3, 3, 3, 3] },
    })
  })
})

describe('flétanque', () => {
  it('fait marquer l’équipe et rouvrir le vainqueur de la mène', () => {
    const { view, change } = run(fletanque(0), mene(1, 2))
    expect(view).toMatchObject({
      thrower: 2,
      roundLabel: 'Flétanque · Mène 2',
      fletanque: { scores: [0, 2], opener: 1 },
    })
    expect(change).toMatchObject({ mene: { holder: 1, points: 2 }, closed: null, next: null })
  })

  it('refuse une mène à plus de six points', () => {
    expect(play(fletanque(), mene(0, 7)).ok).toBe(false)
  })

  it('classe par équipe et enregistre par joueur', () => {
    const match = FINISHED.flétanque()
    expect(readMatch(match).standings).toMatchObject([
      { players: [0, 1], won: true, total: 5, result: '5 à 1' },
      { players: [2, 3], won: false, total: 1, result: '1 à 5' },
    ])
    const menes = [
      { holder: 0, points: 3 },
      { holder: 1, points: 1 },
      { holder: 0, points: 2 },
    ]
    expect(toEntries(match)).toEqual(
      ['ana', 'bob', 'cleo', 'dan'].map((playerId, i) => ({
        playerId,
        darts: [],
        total: i < 2 ? 5 : 1,
        won: i < 2,
        fletanque: { team: i < 2 ? 0 : 1, thrown: 9, menes },
      })),
    )
  })

  it('garde ses équipes pour la revanche', () => {
    const match = FINISHED.flétanque()
    expect(rematch(match).order).toEqual(match.order)
  })
})

describe('jeux au tour par tour', () => {
  it('Killer : élimine, saute l’éliminé et raconte le coup', () => {
    const { view, change } = run(killer(), D(5), D(6), MISS)
    expect(view.lines.map((line) => line.out)).toEqual([false, true, false])
    expect(change).toMatchObject({ next: { player: 2, firstTurn: true } })
    expect(run(killer(), D(5), D(6)).change.note).toMatchObject({ target: 1 })
  })

  it('Killer : qui s’élimine lui-même rend la main aussitôt', () => {
    const { change } = run(killer(), D(5), D(5))
    expect(change).toMatchObject({
      closed: { player: 0, darts: [D(5), D(5)] },
      next: { player: 1 },
    })
  })

  it('Killer : la victoire en cours de volée clôt cette volée', () => {
    const { match } = run(killer(), D(5), D(6))
    expect(run(match, D(7)).change).toMatchObject({
      closed: { player: 0, darts: [D(5), D(6), D(7)] },
      finished: true,
      special: null,
    })
    expect(toEntries(FINISHED.killer()).map(({ total, won }) => [total, won])).toEqual([
      [1, true],
      [0, false],
      [0, false],
    ])
  })

  it('Shanghai : annonce chaque nouvelle manche et compte les points', () => {
    const { change, view } = run(shanghai(), S(9), MISS, MISS, ...times(3, MISS))
    expect(change.next).toMatchObject({ player: 0, round: 'Manche 2 : on vise le 2 !' })
    expect(view.roundLabel).toBe('Shanghai · Manche 2 sur 7 · on vise le 2')
    expect(view.lines[0].counter).toBe(9)
  })

  it('Shanghai : le coup gagnant porte son nom', () => {
    const { change } = run(shanghai(), S(9), D(9), T(9))
    expect(change).toMatchObject({ special: 'Shanghai !', finished: true })
    expect(winners(FINISHED.shanghai())).toEqual([[0]])
    // Au bout des sept manches, personne n'a fait de Shanghai.
    const { change: slow } = run(shanghai(['ana']), ...times(21, MISS))
    expect(slow).toMatchObject({ finished: true, special: null })
  })

  it('Around the clock : dit quoi viser', () => {
    expect(run(start({ game: 'clock', order: ['ana'] }), S(1)).view.goal).toBe('Vise le 2')
  })

  it('Cricket : donne sa grille, et la partie se règle aux points après vingt volées', () => {
    const { view } = run(start({ game: 'cricket', order: ['ana', 'bob'] }), T(20), S(20), MISS)
    expect(view.cricket).toMatchObject({ points: [20, 0] })
    expect(readMatch(FINISHED.cricket())).toMatchObject({
      round: 19,
      roundLabel: 'Cricket · Volée 20 sur 20',
    })
    expect(winners(FINISHED.cricket())).toEqual([[0], [1]])
  })

  it('complète la dernière volée à l’enregistrement', () => {
    const { match } = run(start({ game: 'clock', order: ['ana'] }), S(1))
    expect(toEntries(match)[0].darts).toEqual([S(1), MISS, MISS])
  })
})

describe('direct', () => {
  const people = ['Ana', 'Bob', 'Cléo', 'Dan'].map((name) => ({ name, nickname: null }))

  it('montre qui est à la cible et ses dernières fléchettes', () => {
    const live = toLive(run(challenge(), S(20), T(20), S(5), D(3)).match, people)
    expect(live).toMatchObject({ finished: false, round: 'Volée 1 sur 4' })
    expect(live.rows).toMatchObject([
      { name: 'Ana', active: null, detail: 'S20 T20 S5', score: '85' },
      { name: 'Bob', active: 'à la cible', detail: 'D3', score: '6' },
    ])
  })

  it('compte à rebours au 301', () => {
    expect(toLive(run(game301(), T(20)).match, people).rows).toMatchObject([
      { score: '↓ 241' },
      { score: '↓ 301', detail: 'pas encore tiré' },
    ])
  })

  it('range la flétanque par équipe', () => {
    expect(toLive(run(fletanque(0), mene(1, 2)).match, people).rows).toMatchObject([
      { name: 'Équipe A', active: null, detail: 'Ana & Bob', score: '0' },
      { name: 'Équipe B', active: 'ouvre', detail: 'Cléo & Dan', score: '2' },
    ])
  })

  it('montre le pouvoir de chacun', () => {
    const live = toLive(withPowers(['bug', 'motion']), people)
    expect(live.round).toBe('🃏 Volée 1 sur 4')
    expect(live.rows[0].power).toMatchObject({ used: false })
  })
})

describe('reprise', () => {
  const HOUR = 60 * 60 * 1000

  it('écarte ce qui est vide, illisible, périmé ou d’une autre version', () => {
    const match = challenge()
    const raw = JSON.stringify(match)
    const startedAt = new Date(match.startedAt).getTime()
    expect(parseMatch(null)).toBeNull()
    expect(parseMatch('{')).toBeNull()
    expect(parseMatch('null')).toBeNull()
    expect(parseMatch(raw, startedAt + 5 * HOUR)).toEqual(match)
    expect(parseMatch(raw, startedAt + 7 * HOUR)).toBeNull()
    expect(parseMatch(JSON.stringify({ ...match, version: 0 }))).toBeNull()
  })

  it('garde la rencontre de tournoi', () => {
    const tournament = { id: 't1', slot: 'A-1', label: 'Poule A' }
    const match = start({ game: '301', order: ['ana', 'bob'], tournament })
    expect(parseMatch(JSON.stringify(match))?.tournament).toEqual(tournament)
  })
})
