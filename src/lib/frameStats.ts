export type Smoothness = 'fluide' | 'juste' | 'saccadé'

export interface FrameReport {
  /** Images par seconde, sur la durée médiane d'une image. */
  fps: number
  /** Images par seconde dans les 5 % de moments les plus lents. */
  lowFps: number
  /** Part des images nettement en retard (moins de 40 images/s), de 0 à 1. */
  slowShare: number
  smoothness: Smoothness
}

const SLOW_FRAME_MS = 25
/** En dessous, la mesure ne veut rien dire (page masquée, test coupé). */
const MIN_FRAMES = 30

function percentile(sorted: number[], share: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
}

/** Résume une série de durées d'image (ms). Null si la série est trop courte. */
export function frameReport(deltas: number[]): FrameReport | null {
  if (deltas.length < MIN_FRAMES) return null
  const sorted = [...deltas].sort((a, b) => a - b)
  const fps = Math.round(1000 / percentile(sorted, 0.5))
  const lowFps = Math.round(1000 / percentile(sorted, 0.95))
  const slowShare = deltas.filter((d) => d > SLOW_FRAME_MS).length / deltas.length

  let smoothness: Smoothness = 'saccadé'
  if (fps >= 55 && slowShare <= 0.05) smoothness = 'fluide'
  else if (fps >= 40 && slowShare <= 0.2) smoothness = 'juste'
  return { fps, lowFps, slowShare, smoothness }
}
