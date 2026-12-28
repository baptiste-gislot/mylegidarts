import * as THREE from 'three'
import type { Rare } from '@/lib/dartSkins'
import { paintFlight } from './easel'
import type { Grip } from './rareLooks'
import { RARE_ART } from './rareLooks'
import { paint } from './units'

export interface FlightMaps {
  map: THREE.CanvasTexture
  surface: THREE.CanvasTexture
  relief: THREE.CanvasTexture
}

function texture(canvas: HTMLCanvasElement, colorSpace: THREE.ColorSpace = THREE.NoColorSpace) {
  const made = new THREE.CanvasTexture(canvas)
  made.colorSpace = colorSpace
  made.anisotropy = 4
  return made
}

/** Les trois textures d'un modèle rare : ses couleurs, sa matière et son relief. */
export function flightMaps(rare: Rare): FlightMaps {
  const font = getComputedStyle(document.body).getPropertyValue('--font-display').trim()
  const layers = paintFlight(RARE_ART[rare], font || 'sans-serif')
  return {
    map: texture(layers.color, THREE.SRGBColorSpace),
    surface: texture(layers.surface),
    relief: texture(layers.relief),
  }
}

const GRIP = 256

/** Le fût déroulé : son tour en largeur, sa longueur en hauteur. */
const GRIPS: Record<Grip, (ctx: CanvasRenderingContext2D) => void> = {
  anneaux: (ctx) => {
    for (let y = 40; y < 216; y += 14) ctx.fillRect(0, y, GRIP, 6)
  },
  molete: (ctx) => {
    ctx.beginPath()
    for (let x = -GRIP; x < GRIP * 2; x += 32) {
      ctx.moveTo(x, 40)
      ctx.lineTo(x + 192, 216)
      ctx.moveTo(x + 192, 40)
      ctx.lineTo(x, 216)
    }
    ctx.lineWidth = 7
    ctx.stroke()
  },
  spirale: (ctx) => {
    ctx.beginPath()
    for (let x = -GRIP; x < GRIP * 2; x += 64) {
      ctx.moveTo(x, 36)
      ctx.lineTo(x + GRIP, 220)
    }
    ctx.lineWidth = 15
    ctx.stroke()
  },
  ecailles: (ctx) => {
    ctx.lineWidth = 6
    for (let row = 0; row < 9; row++) {
      for (let x = (row % 2) * 16; x <= GRIP; x += 32) {
        ctx.beginPath()
        ctx.arc(x, 44 + row * 20, 18, 0, Math.PI)
        ctx.stroke()
      }
    }
  },
  fibre: (ctx) => {
    for (let i = 0; i < 16; i++) {
      for (let j = 2; j < 14; j++) {
        if ((i + j) % 4 < 2) ctx.fillRect(i * 16, j * 16, 16, 16)
      }
    }
  },
  lisse: (ctx) => {
    for (const y of [56, 68, 188, 200]) ctx.fillRect(0, y, GRIP, 5)
  },
}

/** La gravure d'un fût, en relief : clair au ras du métal, sombre au fond. */
export function gripTexture(grip: Grip): THREE.CanvasTexture {
  const made = texture(
    paint(GRIP, GRIP, (ctx) => {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, GRIP, GRIP)
      ctx.fillStyle = '#3a3a3a'
      ctx.strokeStyle = '#3a3a3a'
      GRIPS[grip](ctx)
    }),
  )
  made.wrapS = THREE.RepeatWrapping
  return made
}
