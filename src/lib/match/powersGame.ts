// Le défi 4 volées avec pouvoirs : le moteur de lib/powers fait foi, il ne
// reste qu'à le raconter comme les autres jeux.

import {
  canActivate,
  drawAssignments,
  type MatchEvent,
  POWER_BY_ID,
  type PowersReplay,
  type PowerTurn,
  replayPowers,
  sessionPowers,
  virageOptions,
} from '../powers'
import { type Dart, VOLLEYS_PER_SESSION } from '../scoring'
import {
  type ClosedVolley,
  type Game,
  PLAIN,
  type PlayEvent,
  type PowerHand,
  slotsOf,
  WRONG_EVENT,
} from './types'

const isFull = (turn: PowerTurn) => turn.darts.length >= turn.size && turn.darts.every(Boolean)

const thrownIn = (turn: PowerTurn) => turn.darts.filter((dart): dart is Dart => dart !== null)

const powerEvents = (journal: PlayEvent[]): MatchEvent[] =>
  journal.filter((event): event is MatchEvent => event.kind !== 'mene')

/** La volée que la dernière fléchette vient de compléter, relance comprise. */
function closedBy(before: PowersReplay, after: PowersReplay): ClosedVolley | null {
  const index = after.turns.findIndex(
    (turn, i) => isFull(turn) && !(before.turns[i] && isFull(before.turns[i])),
  )
  if (index === -1) return null
  const turn = after.turns[index]
  const rank = after.turns.slice(0, index).filter((t) => t.player === turn.player).length
  const total = after.effectiveVolleyTotals[turn.player][rank]
  return {
    player: turn.player,
    round: turn.round,
    darts: thrownIn(turn),
    total,
    before: after.totals[turn.player] - total,
    busted: false,
    last: turn.round === VOLLEYS_PER_SESSION - 1,
  }
}

export const powersGame: Game = {
  draw: (players) => ({ powers: drawAssignments(players) }),

  refusal(players, draw, journal, event) {
    if (event.kind === 'mene') return WRONG_EVENT
    if (event.kind === 'dart') return null
    const check = canActivate(players, draw.powers ?? [], powerEvents(journal), event)
    return check.ok ? null : check.reason
  },

  replay(players, draw, journal) {
    const assignments = draw.powers ?? []
    const events = powerEvents(journal)
    const replay = replayPowers(players, assignments, events)
    const shown = replay.activeTurn ?? replay.turns[replay.turns.length - 1]
    const before = replay.turns.filter((turn) => turn !== shown && isFull(turn)).at(-1)
    const copyable = [
      ...new Set(replay.usedPowers.map((used) => used.power).filter((power) => power !== 'copie')),
    ]

    const hands = replay.holders.map((held, actor): PowerHand => {
      const last = replay.turns.filter((turn) => turn.player === actor && isFull(turn)).at(-1)
      const check =
        held === null ? null : canActivate(players, assignments, events, { power: held, actor })
      return {
        power: held ?? assignments[actor],
        used: held === null,
        refusal: check === null ? 'Pouvoir déjà utilisé.' : check.ok ? null : check.reason,
        copyable,
        shifts: last
          ? virageOptions(last).map(({ slot, dart }) => ({
              slot,
              from: last.darts[slot] as Dart,
              dart,
            }))
          : [],
      }
    })

    const summaries = sessionPowers(replay, assignments)
    return {
      ...PLAIN,
      finished: replay.finished,
      thrower: shown.player,
      round: shown.round,
      roundLabel: `🃏 Volée ${shown.round + 1} sur ${VOLLEYS_PER_SESSION}`,
      slots: slotsOf(shown.darts, shown.size),
      pendingSlot: replay.pendingSlot,
      lastVolley: before ? { player: before.player, darts: thrownIn(before) } : null,
      lines: replay.totals.map((total, i) => {
        const latest = replay.turns.filter((t) => t.player === i && thrownIn(t).length > 0).at(-1)
        const bonus = replay.bonuses[i]
        return {
          total,
          primary: `${total}`,
          secondary: '',
          counter: total,
          out: false,
          lastDarts: latest ? thrownIn(latest) : [],
          result: `${total} points`,
          remark: bonus > 0 ? `dont +${bonus} de bonus` : null,
        }
      }),
      powers: hands,
      winners: null,
      closed:
        events.at(-1)?.kind === 'dart'
          ? closedBy(replayPowers(players, assignments, events.slice(0, -1)), replay)
          : null,
      rows: replay.dartsByPlayer.map((darts, i) => ({ darts, powers: summaries[i] })),
    }
  },

  opening: (draw, names) => ({
    reveals: (draw.powers ?? []).map((id, i) => {
      const { emoji, title, description } = POWER_BY_ID[id]
      return `${emoji} ${names[i]} reçoit « ${title} » — ${description}`
    }),
    lead: 'Tirage des pouvoirs effectué !',
  }),
}
