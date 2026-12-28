// Les jeux au tour par tour dans la partie en cours. Leurs particularités
// (tirage, manches, fin spéciale) vivent dans leur fiche du catalogue.

import { TURN_GAMES, type TurnGameId } from '../gameCatalog'
import { padVolley } from '../play301'
import { DARTS_PER_VOLLEY, sessionTotal } from '../scoring'
import { dartsOf, type Game, PLAIN, slotsOf, WRONG_EVENT } from './types'

export function turnGame(id: TurnGameId): Game {
  const game = TURN_GAMES[id]
  return {
    draw: game.draw,

    refusal: (_players, _draw, _journal, event) => (event.kind === 'dart' ? null : WRONG_EVENT),

    replay(players, draw, journal) {
      const darts = dartsOf(journal)
      const replay = game.replay(players, draw, darts)
      const { state, finished } = replay
      // La volée que le dernier lancer a close, et la partie telle qu'elle
      // était juste avant : c'est d'elle que viennent son lanceur et sa manche.
      const closing = finished || replay.volleyClosed ? replay.lastVolley : null
      const start = closing && game.replay(players, draw, darts.slice(0, -closing.darts.length))
      const round = finished && start ? start.round : replay.round
      const thrower = replay.current ?? closing?.player ?? 0
      const view = game.view(state, thrower)

      return {
        ...PLAIN,
        finished,
        thrower,
        round,
        roundLabel: `${game.label} · ${game.roundLabel(state, round)}`,
        goal: game.goal(view),
        slots: slotsOf(finished && closing ? closing.darts : replay.volley, DARTS_PER_VOLLEY),
        lastVolley: finished ? (start?.lastVolley ?? null) : replay.lastVolley,
        lines: replay.dartsByPlayer.map((own, i) => {
          const total = game.total(state, i)
          const result = game.totalLabel(total)
          return {
            ...game.view(state, i),
            total,
            counter: game.counter(state, i),
            out: game.isOut(state, i),
            // Les volées vont par trois : un éliminé ne lance plus après la sienne.
            lastDarts: own.slice(-(own.length % DARTS_PER_VOLLEY || DARTS_PER_VOLLEY)),
            result,
            remark: result,
          }
        }),
        cricket: game.cricket(state),
        winners: replay.winners,
        closed:
          closing && start
            ? {
                player: closing.player,
                round: start.round,
                darts: closing.darts,
                total: sessionTotal(closing.darts),
                before: game.total(start.state, closing.player),
                busted: false,
                last: false,
              }
            : null,
        note: replay.lastNote,
        special: finished ? game.specialWin(state) : null,
        roundCall: finished ? null : game.roundCall(state, round),
        rows: replay.dartsByPlayer.map((own) => ({ darts: padVolley(own) })),
      }
    },

    opening: (draw, names) => ({
      reveals: game.reveals(draw, names),
      lead: [`${game.label}, c’est parti !`, game.openingCall(draw)].filter(Boolean).join(' '),
    }),
  }
}
