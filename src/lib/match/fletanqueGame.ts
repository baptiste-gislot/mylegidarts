// La flétanque dans la partie en cours : l'événement est le décompte d'une
// mène, et le score appartient à l'équipe.

import {
  DARTS_PER_TEAM,
  drawOpener,
  type FletanqueEvent,
  otherSide,
  replayFletanque,
  SIDE_LABEL,
  type Side,
  sessionFletanque,
  TARGET_SCORE,
  teamOf,
  teamPlayers,
} from '../fletanque'
import { type Game, PLAIN, WRONG_EVENT } from './types'

const SIDES: Side[] = [0, 1]

/** Une équipe, dans la bouche de l'annonceur. */
export const teamSpeech = (side: Side) => (side === 0 ? 'L’équipe A' : 'L’équipe B')

export const fletanqueGame: Game = {
  draw: () => ({ opener: drawOpener() }),

  refusal(_players, _draw, _journal, event) {
    if (event.kind !== 'mene') return WRONG_EVENT
    const possible = event.holder === null || (event.points >= 0 && event.points <= DARTS_PER_TEAM)
    return possible ? null : `Une mène rapporte ${DARTS_PER_TEAM} points au plus.`
  },

  replay(players, draw, journal) {
    const menes = journal.filter((event): event is FletanqueEvent => event.kind === 'mene')
    const replay = replayFletanque(draw.opener ?? 0, menes)
    const rows = sessionFletanque(replay)
    const round = replay.finished ? replay.menes.length - 1 : replay.menes.length
    return {
      ...PLAIN,
      finished: replay.finished,
      thrower: teamPlayers(replay.opener)[0],
      round,
      roundLabel: `Flétanque · Mène ${round + 1}`,
      slots: [],
      lastVolley: null,
      lines: Array.from({ length: players }, (_, i) => {
        const side = teamOf(i)
        const total = replay.scores[side]
        return {
          total,
          primary: `${total}`,
          secondary: SIDE_LABEL[side],
          counter: total,
          out: false,
          lastDarts: [],
          result: `${total} à ${replay.scores[otherSide(side)]}`,
          remark: null,
        }
      }),
      fletanque: { scores: replay.scores, opener: replay.opener, menes: replay.menes },
      winners: replay.winner === null ? [] : teamPlayers(replay.winner),
      sides: SIDES.map(teamPlayers),
      closed: null,
      mene: replay.menes.at(-1) ?? null,
      rows: rows.map((fletanque) => ({ darts: [], fletanque })),
    }
  },

  opening: (draw, names) => ({
    reveals: SIDES.map(
      (side) =>
        `${SIDE_LABEL[side]} : ${teamPlayers(side)
          .map((i) => names[i])
          .join(' & ')}`,
    ),
    lead: `Flétanque ! Premier à ${TARGET_SCORE} points. ${teamSpeech(draw.opener ?? 0)} ouvre la mène.`,
  }),
}
