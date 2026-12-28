import * as THREE from 'three'
import type { Rare } from '@/lib/dartSkins'
import { paint } from './units'

const SIZE = 256

/**
 * Les motifs peints des modèles rares. L'axe de la fléchette est à gauche,
 * l'avant en bas : le motif se répète sur les quatre ailettes.
 */
const ART: Partial<Record<Rare, (ctx: CanvasRenderingContext2D) => void>> = {
  damier: (ctx) => {
    const cell = SIZE / 8
    ctx.fillStyle = '#f4f6ff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = '#12151f'
    for (let x = 0; x < 8; x++) {
      for (let y = x % 2; y < 8; y += 2) ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  },
  flammes: (ctx) => {
    ctx.fillStyle = '#1a0d10'
    ctx.fillRect(0, 0, SIZE, SIZE)
    // Trois rideaux de flammes, du rouge à l'arrière au jaune près de l'avant.
    for (const [color, reach] of [
      ['#e5281f', 0.94],
      ['#ff8a1f', 0.68],
      ['#ffe066', 0.4],
    ] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, SIZE)
      const tongues = 4
      for (let i = 0; i < tongues; i++) {
        const x = (i / tongues) * SIZE
        const width = SIZE / tongues
        const tip = SIZE * (1 - reach * (i % 2 === 0 ? 1 : 0.76))
        ctx.quadraticCurveTo(x + width * 0.1, tip + SIZE * 0.3, x + width * 0.6, tip)
        ctx.quadraticCurveTo(
          x + width * 0.62,
          tip + SIZE * 0.24,
          x + width,
          SIZE * (1 - reach * 0.42),
        )
      }
      ctx.lineTo(SIZE, SIZE)
      ctx.fill()
    }
  },
  croissant: (ctx) => {
    const crust = ctx.createLinearGradient(0, 0, 0, SIZE)
    crust.addColorStop(0, '#8f4410')
    crust.addColorStop(0.5, '#d98a2b')
    crust.addColorStop(1, '#9c5014')
    ctx.fillStyle = crust
    ctx.fillRect(0, 0, SIZE, SIZE)
    // Les tours de la pâte.
    for (let i = -1; i < 7; i++) {
      const y = i * 44
      ctx.strokeStyle = '#5e2a08'
      ctx.lineWidth = 7
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.quadraticCurveTo(SIZE * 0.55, y + 14, SIZE, y + 70)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(255, 206, 120, 0.7)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(0, y + 13)
      ctx.quadraticCurveTo(SIZE * 0.55, y + 27, SIZE, y + 83)
      ctx.stroke()
    }
  },
  galaxie: (ctx) => {
    ctx.fillStyle = '#1b1147'
    ctx.fillRect(0, 0, SIZE, SIZE)
    for (const [x, y, r, color] of [
      [0.7, 0.3, 0.6, 'rgba(232, 92, 214, 0.75)'],
      [0.25, 0.65, 0.55, 'rgba(64, 176, 255, 0.7)'],
      [0.85, 0.85, 0.4, 'rgba(140, 104, 255, 0.8)'],
    ] as const) {
      const cloud = ctx.createRadialGradient(x * SIZE, y * SIZE, 0, x * SIZE, y * SIZE, r * SIZE)
      cloud.addColorStop(0, color)
      cloud.addColorStop(1, 'rgba(27, 17, 71, 0)')
      ctx.fillStyle = cloud
      ctx.fillRect(0, 0, SIZE, SIZE)
    }
    ctx.fillStyle = '#ffffff'
    // Un semis d'étoiles toujours identique, par angle d'or.
    for (let i = 1; i < 70; i++) {
      ctx.globalAlpha = 0.45 + ((i * 7) % 10) / 18
      ctx.beginPath()
      ctx.arc(((i * 0.618) % 1) * SIZE, ((i * 0.381 * 1.7) % 1) * SIZE, i % 9 === 0 ? 4 : 1.7, 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  },
}

/** Le motif d'un modèle rare, ou null s'il n'est fait que de matière. */
export function flightTexture(rare: Rare): THREE.CanvasTexture | null {
  const art = ART[rare]
  if (!art) return null
  const texture = new THREE.CanvasTexture(paint(SIZE, SIZE, art))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
