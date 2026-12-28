import { useSyncExternalStore } from 'react'

/** Un poste à souris : le même critère que la mise en page du plateau (globals.css). */
const DESK = '(hover: hover) and (pointer: fine) and (min-width: 900px)'

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(DESK)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const isDesk = () => window.matchMedia(DESK).matches

/** Vrai sur un poste à souris, où la cible 3D se joue ; faux au premier rendu. */
export const useDesk = () => useSyncExternalStore(subscribe, isDesk, () => false)
