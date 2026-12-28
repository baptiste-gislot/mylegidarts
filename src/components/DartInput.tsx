'use client'

import { type Ref, useState, useSyncExternalStore } from 'react'
import type { DartSkin } from '@/lib/dartSkins'
import { BOARD_SECTORS } from '@/lib/heatmap'
import type { Dart } from '@/lib/scoring'
import { Board3D, type BoardHandle, type GhostDarts } from './Board3D'

/** Un poste à souris : le même critère que la mise en page du plateau (globals.css). */
const DESK = '(hover: hover) and (pointer: fine) and (min-width: 900px)'
const subscribeDesk = (onChange: () => void) => {
  const query = window.matchMedia(DESK)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const isDesk = () => window.matchMedia(DESK).matches

/** Charge la 3D d'avance, pendant qu'on choisit le jeu et les joueurs. */
export function preloadBoard(): void {
  if (isDesk()) void import('@/lib/board3d/stage').catch(() => {})
}

interface DartInputProps {
  /** Le plateau 3D ; reste vide au pavé. */
  board?: Ref<BoardHandle>
  /** Fléchettes déjà saisies dans la volée en cours (null = emplacement vide). */
  volley: (Dart | null)[]
  /** Dernière volée achevée, encore plantée quand la main passe. */
  lastVolley: { player: number; darts: Dart[] } | null
  /** Rang du joueur à la cible. */
  thrower: number
  /** Les fléchettes de chacun, dans l'ordre de passage. */
  skins: DartSkin[]
  ghost?: GhostDarts | null
  onThrow: (dart: Dart) => void
  onUndo: () => void
  undoDisabled: boolean
}

/**
 * La saisie d'une fléchette : la cible 3D sur un poste à souris, le pavé sur
 * écran tactile. Le CSS choisit selon le pointeur, donc pas de saut au
 * chargement ; si la 3D ne démarre pas, le pavé prend la place de la cible.
 */
export function DartInput({
  board,
  volley,
  lastVolley,
  thrower,
  skins,
  ghost,
  onThrow,
  onUndo,
  undoDisabled,
}: DartInputProps) {
  const desk = useSyncExternalStore(subscribeDesk, isDesk, () => false)
  const [failed, setFailed] = useState(false)
  const extras = (
    <div className="dart-extras">
      <button
        type="button"
        className="key key--miss"
        onClick={() => onThrow({ sector: 0, mult: 1 })}
      >
        Raté
      </button>
      <button type="button" className="key key--undo" onClick={onUndo} disabled={undoDisabled}>
        Annuler
      </button>
    </div>
  )

  return (
    <div className={failed ? 'dart-input dart-input--pad' : 'dart-input'}>
      <div className="dart-input__board">
        {desk && !failed && (
          <Board3D
            ref={board}
            volley={volley}
            lastVolley={lastVolley}
            thrower={thrower}
            skins={skins}
            ghost={ghost}
            onThrow={onThrow}
            onFail={() => setFailed(true)}
          />
        )}
        {extras}
      </div>
      <div className="dart-input__pad">
        <DartPad onThrow={onThrow} />
        {extras}
      </div>
    </div>
  )
}

/** Le pavé tactile : un numéro par case dans l'ordre de la cible, double et triple en direct. */
function DartPad({ onThrow }: { onThrow: (dart: Dart) => void }) {
  return (
    <div className="dart-pad">
      <div className="dart-pad__sectors">
        {BOARD_SECTORS.map((sector) => (
          <div key={sector} className="dart-pad__cell">
            <button
              type="button"
              className="dart-pad__single"
              onClick={() => onThrow({ sector, mult: 1 })}
              aria-label={`Simple ${sector}`}
            >
              {sector}
            </button>
            <button
              type="button"
              className="dart-pad__double"
              onClick={() => onThrow({ sector, mult: 2 })}
              aria-label={`Double ${sector}`}
            >
              D
            </button>
            <button
              type="button"
              className="dart-pad__triple"
              onClick={() => onThrow({ sector, mult: 3 })}
              aria-label={`Triple ${sector}`}
            >
              T
            </button>
          </div>
        ))}
      </div>
      <div className="dart-pad__bulls">
        <button
          type="button"
          className="key key--bull25"
          onClick={() => onThrow({ sector: 25, mult: 1 })}
        >
          25
        </button>
        <button
          type="button"
          className="key key--bull50"
          onClick={() => onThrow({ sector: 25, mult: 2 })}
        >
          Bull
        </button>
      </div>
    </div>
  )
}
