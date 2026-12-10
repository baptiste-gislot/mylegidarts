// Le finish au 301 : la combinaison conseillée pour descendre pile à zéro.
//
// Sortie sèche : n'importe quelle fléchette peut finir. On cherche le moins
// de fléchettes possible ; à nombre égal, les zones les plus larges (un
// simple se rate moins qu'un double ou un triple), puis les plus grosses
// fléchettes d'abord (T20 T20 S1 plutôt que T20 T14 S19), et le 20 de
// préférence, là où le joueur vise déjà.

import type { Dart, Mult } from './scoring'
import { DARTS_PER_VOLLEY, dartValue } from './scoring'

/** Effort de chaque zone : plus c'est petit sur la cible, plus c'est cher. */
function effort(dart: Dart): number {
  if (dart.sector === 25) return dart.mult === 2 ? 4 : 3
  return dart.mult === 1 ? 1 : 3
}

const TARGETS: Dart[] = [
  ...Array.from({ length: 20 }, (_, i) => i + 1).flatMap((sector) =>
    ([1, 2, 3] as Mult[]).map((mult) => ({ sector, mult })),
  ),
  { sector: 25, mult: 1 },
  { sector: 25, mult: 2 },
]

/** Coût d'une combinaison, comparé dans l'ordre des critères. */
function cost(combo: Dart[]): number[] {
  const values = [0, 1, 2].map((i) => (combo[i] ? -dartValue(combo[i]) : 0))
  return [
    combo.length,
    combo.reduce((sum, d) => sum + effort(d), 0),
    ...values,
    combo[0].sector === 20 ? 0 : 1,
  ]
}

function cheaper(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

/**
 * Le finish conseillé pour `remaining` points avec `dartsLeft` fléchettes,
 * ou null s'il n'y en a pas (trop loin, ou plus de fléchette).
 */
export function suggestCheckout(remaining: number, dartsLeft = DARTS_PER_VOLLEY): Dart[] | null {
  if (remaining <= 0 || dartsLeft <= 0 || remaining > dartsLeft * 60) return null
  let best: Dart[] | null = null
  let bestCost: number[] = []
  const consider = (combo: Dart[]) => {
    const c = cost(combo)
    if (best === null || cheaper(c, bestCost)) {
      best = combo
      bestCost = c
    }
  }
  for (const a of TARGETS) {
    const afterA = remaining - dartValue(a)
    if (afterA === 0) consider([a])
    if (afterA <= 0 || dartsLeft < 2) continue
    for (const b of TARGETS) {
      // La plus grosse fléchette d'abord : chaque combinaison n'est vue qu'une fois.
      if (dartValue(b) > dartValue(a)) continue
      const afterB = afterA - dartValue(b)
      if (afterB === 0) consider([a, b])
      if (afterB <= 0 || dartsLeft < 3) continue
      for (const c of TARGETS) {
        if (dartValue(c) > dartValue(b)) continue
        if (afterB - dartValue(c) === 0) consider([a, b, c])
      }
    }
  }
  return best
}

/** Une fléchette telle que l'annonceur la dit : « triple 20 », « bull »… */
export function spokenDart(dart: Dart): string {
  if (dart.sector === 25) return dart.mult === 2 ? 'bull' : '25'
  if (dart.mult === 3) return `triple ${dart.sector}`
  if (dart.mult === 2) return `double ${dart.sector}`
  return String(dart.sector)
}

/** « Il reste 70 : triple 20, 10. » — null quand il n'y a pas de finish. */
export function spokenCheckout(remaining: number): string | null {
  const combo = suggestCheckout(remaining)
  if (combo === null) return null
  return `Il reste ${remaining} : ${combo.map(spokenDart).join(', ')}.`
}
