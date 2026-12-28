import { type Badge, FAMILIES } from '@/lib/badges'

/** L'énigme d'un trophée secret, ou l'étagère à finir pour la lire. */
export function Clue({ badge: { clue }, className }: { badge: Badge; className: string }) {
  if (!clue) return null
  const shelf = FAMILIES.find(({ id }) => id === clue.shelf)?.label
  return (
    <span className={className} data-solved={clue.text !== null || undefined}>
      {clue.text ?? `Énigme à lire une fois l’étagère ${shelf} complète`}
    </span>
  )
}
