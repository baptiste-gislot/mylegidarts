// Le défi 4 volées et le 301 : chacun sa volée, à tour de rôle. Seule change
// la façon de compter, et ce qui clôt une volée ou la partie.

import { padVolley, replay301, START_301 } from '../play301'
import { DARTS_PER_VOLLEY, type Dart, sessionTotal, VOLLEYS_PER_SESSION } from '../scoring'
import {
  type ClosedVolley,
  dartsOf,
  type Game,
  PLAIN,
  type PlayEvent,
  type PlayerLine,
  type Replay,
  slotsOf,
  WRONG_EVENT,
} from './types'

const onlyDarts = (event: PlayEvent) => (event.kind === 'dart' ? null : WRONG_EVENT)

function replayVolleys(players: number, journal: PlayEvent[], is301: boolean): Replay {
  const scoreOf = (darts: Dart[]) => (is301 ? replay301(darts).scored : sessionTotal(darts))
  /** Volées closes de chacun, complétées à trois fléchettes comme en base. */
  const kept: Dart[][] = Array.from({ length: players }, () => [])
  const lastThrown: Dart[][] = Array.from({ length: players }, () => [])
  const closedVolleys: ClosedVolley[] = []
  let volley: Dart[] = []
  let thrower = 0
  let round = 0
  let finished = false
  let justClosed = false

  for (const dart of dartsOf(journal)) {
    if (finished) break
    volley = [...volley, dart]
    lastThrown[thrower] = volley
    const count = is301 ? replay301([...kept[thrower], ...volley]) : null
    const busted = count?.lastVolleyBusted ?? false
    const won = count?.finished ?? false
    justClosed = won || busted || volley.length === DARTS_PER_VOLLEY
    if (!justClosed) continue

    closedVolleys.push({
      player: thrower,
      round,
      darts: volley,
      total: busted ? 0 : sessionTotal(volley),
      before: scoreOf(kept[thrower]),
      busted,
      last: !is301 && round === VOLLEYS_PER_SESSION - 1,
    })
    kept[thrower].push(...padVolley(volley))
    const roundOver = thrower === players - 1
    finished = is301 ? won : roundOver && round === VOLLEYS_PER_SESSION - 1
    // Partie finie, la dernière volée reste à l'écran.
    if (finished) break
    volley = []
    thrower = (thrower + 1) % players
    if (roundOver) round += 1
  }

  const darts = kept.map((own, i) => (i === thrower && !finished ? [...own, ...volley] : own))
  const lines = darts.map((own, i): PlayerLine => {
    const base = { secondary: '', out: false, lastDarts: lastThrown[i] }
    if (!is301) {
      const total = sessionTotal(own)
      return {
        ...base,
        total,
        primary: `${total}`,
        counter: total,
        result: `${total} points`,
        remark: null,
      }
    }
    const { scored, remaining, finished: done } = replay301(own)
    const result = done ? '301 franchi' : `reste ${remaining}`
    return {
      ...base,
      total: scored,
      primary: `${remaining}`,
      counter: remaining,
      result,
      remark: result,
    }
  })

  return {
    ...PLAIN,
    finished,
    thrower,
    round,
    roundLabel: is301
      ? `301 · volée ${round + 1}`
      : `Volée ${round + 1} sur ${VOLLEYS_PER_SESSION}`,
    slots: slotsOf(volley, DARTS_PER_VOLLEY),
    lastVolley: closedVolleys.at(finished ? -2 : -1) ?? null,
    lines,
    winners: is301 ? (finished ? [thrower] : []) : null,
    closed: justClosed ? (closedVolleys.at(-1) ?? null) : null,
    special: is301 && finished ? 'Finish !' : null,
    remaining: is301 && !finished ? START_301 - lines[thrower].total : null,
    rows: darts.map((own) => ({ darts: own })),
  }
}

export const challengeGame: Game = {
  draw: () => ({}),
  refusal: (_players, _draw, _journal, event) => onlyDarts(event),
  replay: (players, _draw, journal) => replayVolleys(players, journal, false),
  opening: () => ({ reveals: [], lead: 'C’est parti !' }),
}

export const game301: Game = {
  draw: () => ({}),
  refusal: (_players, _draw, _journal, event) => onlyDarts(event),
  replay: (players, _draw, journal) => replayVolleys(players, journal, true),
  opening: () => ({ reveals: [], lead: '301, c’est parti !' }),
}
