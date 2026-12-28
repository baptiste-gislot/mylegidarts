import * as THREE from 'three'
import type { Family } from '@/lib/badges'

/** Points du contour : assez pour les dents de l'engrenage, sans facettes sur le rond. */
const STEPS = 240

type Radius = (angle: number) => number

/** Un carré aux coins plus ou moins ronds selon `power` ; sous 2, il devient losange. */
const squircle =
  (a: number, b: number, power: number): Radius =>
  (angle) =>
    (Math.abs(Math.cos(angle) / a) ** power + Math.abs(Math.sin(angle) / b) ** power) **
    (-1 / power)

/** Une onde de `count` crans autour du contour, de 0 à 1. */
const wave = (angle: number, count: number) => 0.5 + 0.5 * Math.cos(angle * count)

const top = squircle(0.94, 0.88, 7)
const point = squircle(0.94, 1.12, 1.65)

/** La silhouette de chaque famille, en distance au centre ; l'angle part de la droite. */
const RADIUS: Record<Family, Radius> = {
  precision: () => 1,
  // Un soleil à seize pointes.
  scores: (angle) => 1.04 - 0.13 * Math.abs((((((angle / Math.PI) * 8) % 1) + 1) % 1) - 0.5) * 2,
  // Un engrenage.
  regularite: (angle) => 0.95 + 0.055 * Math.tanh(4 * Math.cos(angle * 12)),
  // Un pentagone pointe en haut.
  progression: (angle) => {
    const side = (Math.PI * 2) / 5
    const from = (((angle - Math.PI / 2) % side) + side) % side
    const straight = (0.88 / Math.cos(from - side / 2)) * 1
    return THREE.MathUtils.lerp(straight, 0.97, 0.28)
  },
  assiduite: squircle(0.92, 0.92, 5),
  // Un écu.
  duels: (angle) => (Math.sin(angle) > 0 ? top(angle) : point(angle)),
  jeux: () => 1,
  // Une cocarde.
  tournois: (angle) => 0.93 + 0.1 * Math.sqrt(wave(angle, 12)),
  secrets: squircle(1.14, 1.14, 1.4),
}

/** Taille de l'icône et hauteur de son centre, pour qu'elle tienne dans la silhouette. */
export const ICON: Record<Family, { size: number; y: number }> = {
  precision: { size: 1.24, y: 0 },
  scores: { size: 1.1, y: 0 },
  regularite: { size: 1.14, y: 0 },
  progression: { size: 1.08, y: -0.03 },
  assiduite: { size: 1.2, y: 0 },
  duels: { size: 1.14, y: 0.06 },
  jeux: { size: 1.14, y: 0 },
  tournois: { size: 1.14, y: 0 },
  secrets: { size: 0.98, y: 0 },
}

/** Le contour d'une famille, rentré de `inset`. */
export function outline(family: Family, inset = 0): THREE.Vector2[] {
  return Array.from({ length: STEPS }, (_, i) => {
    const angle = (i / STEPS) * Math.PI * 2
    const radius = RADIUS[family](angle) - inset
    return new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius)
  })
}
