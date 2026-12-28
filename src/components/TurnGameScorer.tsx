'use client'

import type { Ref } from 'react'
import type { DartSkin } from '@/lib/dartSkins'
import { TURN_GAMES, type TurnGameId } from '@/lib/gameCatalog'
import { CRICKET_ROUNDS, CRICKET_TARGETS, type CricketState } from '@/lib/games/cricket'
import { SHANGHAI_ROUNDS, type ShanghaiState } from '@/lib/games/shanghai'
import { DARTS_PER_VOLLEY, type Dart, dartLabel, dartValue } from '@/lib/scoring'
import type { TurnReplay } from '@/lib/turnGames'
import type { BoardHandle } from './Board3D'
import { DartInput } from './DartInput'
import { LastVolley } from './LastVolley'
import { RollingNumber } from './RollingNumber'
import { SoundToggle } from './SoundToggle'

interface TurnGameScorerProps {
  game: TurnGameId
  replay: TurnReplay<unknown>
  names: string[]
  /** Les fléchettes de chacun, dans l'ordre de passage. */
  skins: DartSkin[]
  onThrow: (dart: Dart) => void
  onUndo: () => void
  undoDisabled: boolean
  onAbandon: () => void
  board?: Ref<BoardHandle>
}

/** Marques du Cricket : une barre, une croix, une croix cerclée (fermé). */
const MARK_GLYPHS = ['', '/', '✕', 'ⓧ']

function roundLabel(game: TurnGameId, round: number, state: unknown): string {
  if (game === 'shanghai') {
    const last = Math.min(round, SHANGHAI_ROUNDS - 1)
    const target = (state as ShanghaiState).targets[last]
    return `Manche ${last + 1} sur ${SHANGHAI_ROUNDS} · on vise le ${target}`
  }
  if (game === 'cricket')
    return `Volée ${Math.min(round + 1, CRICKET_ROUNDS)} sur ${CRICKET_ROUNDS}`
  return `Tour ${round + 1}`
}

/** L'écran de jeu des parties au tour par tour : tableau à gauche, cible à droite. */
export function TurnGameScorer({
  game,
  replay,
  names,
  skins,
  onThrow,
  onUndo,
  undoDisabled,
  onAbandon,
  board,
}: TurnGameScorerProps) {
  const entry = TURN_GAMES[game]
  // Partie finie, la volée gagnante reste à l'écran le temps des célébrations.
  const final = replay.finished ? replay.lastVolley : null
  const current = replay.current ?? final?.player ?? 0
  const volley = final?.darts ?? replay.volley
  const view = entry.view(replay.state, current)

  return (
    <div className="scorer">
      <div className="scorer__status">
        <div>
          <p className="scorer__volley">
            {entry.label} · {roundLabel(game, replay.round, replay.state)}
          </p>
          <p className="scorer__thrower" key={current}>
            {names[current]}
          </p>
          {game === 'clock' && <p className="scorer__goal">Vise le {view.primary}</p>}
        </div>
        <div className="scorer__actions">
          <SoundToggle />
          <button type="button" className="button-ghost" onClick={onAbandon}>
            Abandonner
          </button>
        </div>
      </div>

      <div className="scorer__slots">
        {Array.from({ length: DARTS_PER_VOLLEY }, (_, i) => {
          const dart = volley[i]
          return (
            <div key={i} className={dart ? 'slot slot--filled' : 'slot'}>
              <span className="slot__index">{i + 1}</span>
              {dart && (
                <>
                  <span className="slot__label">{dartLabel(dart)}</span>
                  <span className="slot__value">{dartValue(dart)}</span>
                </>
              )}
            </div>
          )
        })}
      </div>

      {!final && replay.lastVolley && names.length > 1 && (
        <LastVolley
          name={names[replay.lastVolley.player]}
          darts={replay.lastVolley.darts}
          showTotal={false}
        />
      )}

      {game === 'cricket' ? (
        <CricketGrid state={replay.state as CricketState} names={names} current={current} />
      ) : (
        <ol className="scoreboard" aria-label="Scores">
          {names.map((name, i) => {
            const line = entry.view(replay.state, i)
            const out = game === 'killer' && line.primary === '✕'
            return (
              <li
                key={i}
                className={[
                  'scoreboard__row',
                  i === current ? 'scoreboard__row--active' : '',
                  out ? 'scoreboard__row--out' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={i === current ? 'step' : undefined}
              >
                <span className="scoreboard__who">
                  <span className="scoreboard__name">{name}</span>
                  <span className="scoreboard__detail">{line.secondary}</span>
                </span>
                {/* Les points défilent ; un numéro à viser ou des vies, non. */}
                {game === 'shanghai' ? (
                  <RollingNumber className="scoreboard__score" value={Number(line.primary)} />
                ) : (
                  <span className="scoreboard__score">{line.primary}</span>
                )}
              </li>
            )
          })}
        </ol>
      )}

      <DartInput
        board={board}
        volley={[0, 1, 2].map((i) => volley[i] ?? null)}
        lastVolley={final ? null : replay.lastVolley}
        thrower={current}
        skins={skins}
        onThrow={onThrow}
        onUndo={onUndo}
        undoDisabled={undoDisabled}
      />
    </div>
  )
}

function CricketGrid({
  state,
  names,
  current,
}: {
  state: CricketState
  names: string[]
  current: number
}) {
  return (
    <table className="cricket">
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Numéro</span>
          </th>
          {names.map((name, p) => (
            <th
              key={p}
              scope="col"
              className={
                p === current ? 'cricket__player cricket__player--active' : 'cricket__player'
              }
            >
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {CRICKET_TARGETS.map((target, t) => {
          const closedByAll = state.marks.every((row) => row[t] >= 3)
          return (
            <tr
              key={target}
              className={closedByAll ? 'cricket__row cricket__row--dead' : 'cricket__row'}
            >
              <th scope="row" className="cricket__target">
                {target === 25 ? 'Bull' : target}
              </th>
              {state.marks.map((row, p) => (
                <td
                  key={p}
                  className={
                    row[t] >= 3 ? 'cricket__marks cricket__marks--closed' : 'cricket__marks'
                  }
                >
                  {MARK_GLYPHS[row[t]]}
                </td>
              ))}
            </tr>
          )
        })}
        <tr className="cricket__points">
          <th scope="row">Points</th>
          {state.points.map((pts, p) => (
            <td key={p}>
              <RollingNumber value={pts} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
