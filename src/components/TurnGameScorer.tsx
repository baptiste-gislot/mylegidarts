'use client'

import type { Ref } from 'react'
import { CRICKET_TARGETS, type CricketState } from '@/lib/games/cricket'
import type { MatchView } from '@/lib/match/inProgress'
import type { Gear, Outfit } from '@/lib/rewards'
import { type Dart, dartLabel, dartValue } from '@/lib/scoring'
import type { BoardHandle } from './Board3D'
import { DartInput } from './DartInput'
import { LastVolley } from './LastVolley'
import { RollingNumber } from './RollingNumber'
import { SoundToggle } from './SoundToggle'

interface TurnGameScorerProps {
  view: MatchView
  names: string[]
  /** Ce que chacun porte à la cible, dans l'ordre de passage. */
  outfits: Outfit[]
  gears: Gear[]
  onThrow: (dart: Dart) => void
  onUndo: () => void
  onAbandon: () => void
  board?: Ref<BoardHandle>
}

/** Marques du Cricket : une barre, une croix, une croix cerclée (fermé). */
const MARK_GLYPHS = ['', '/', '✕', 'ⓧ']

/** L'écran de jeu des parties au tour par tour : tableau à gauche, cible à droite. */
export function TurnGameScorer({
  view,
  names,
  outfits,
  gears,
  onThrow,
  onUndo,
  onAbandon,
  board,
}: TurnGameScorerProps) {
  const { cricket, goal, lines, slots, thrower } = view
  // Partie finie, la volée gagnante reste seule à l'écran le temps des célébrations.
  const lastVolley = view.finished ? null : view.lastVolley

  return (
    <div className="scorer">
      <div className="scorer__status">
        <div>
          <p className="scorer__volley">{view.roundLabel}</p>
          <p className="scorer__thrower" key={thrower}>
            {names[thrower]}
          </p>
          {goal !== null && <p className="scorer__goal">{goal}</p>}
        </div>
        <div className="scorer__actions">
          <SoundToggle />
          <button type="button" className="button-ghost" onClick={onAbandon}>
            Abandonner
          </button>
        </div>
      </div>

      <div className="scorer__slots">
        {slots.map((dart, i) => (
          <div key={i} className={dart ? 'slot slot--filled' : 'slot'}>
            <span className="slot__index">{i + 1}</span>
            {dart && (
              <>
                <span className="slot__label">{dartLabel(dart)}</span>
                <span className="slot__value">{dartValue(dart)}</span>
              </>
            )}
          </div>
        ))}
      </div>

      {lastVolley && names.length > 1 && (
        <LastVolley name={names[lastVolley.player]} darts={lastVolley.darts} showTotal={false} />
      )}

      {cricket ? (
        <CricketGrid state={cricket} names={names} current={thrower} />
      ) : (
        <ol className="scoreboard" aria-label="Scores">
          {names.map((name, i) => {
            const line = lines[i]
            return (
              <li
                key={i}
                className={[
                  'scoreboard__row',
                  i === thrower ? 'scoreboard__row--active' : '',
                  line.out ? 'scoreboard__row--out' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={i === thrower ? 'step' : undefined}
              >
                <span className="scoreboard__who">
                  <span className="scoreboard__name">{name}</span>
                  <span className="scoreboard__detail">{line.secondary}</span>
                </span>
                {/* Les points défilent ; un numéro à viser ou des vies, non. */}
                {line.counter !== null ? (
                  <RollingNumber className="scoreboard__score" value={line.counter} />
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
        volley={slots}
        lastVolley={lastVolley}
        thrower={thrower}
        outfits={outfits}
        gears={gears}
        onThrow={onThrow}
        onUndo={onUndo}
        undoDisabled={!view.canUndo}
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
