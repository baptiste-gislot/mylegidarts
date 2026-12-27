import * as THREE from 'three'
import { BOARD_MM } from '@/lib/realBoard'
import { MM, paint } from './units'

const EDGE = BOARD_MM.edge * MM
const HALO_RADIUS = EDGE + 0.42

interface Wave {
  start: number
  color: THREE.Color
  strength: number
}

export interface Decor {
  group: THREE.Group
  /** Projecteurs et public : la part du décor que les réglages allégés retirent. */
  extras: THREE.Group
  /** Une onde de lumière part de la cible et traverse le mur de LED. */
  pulse: (color: string, strength: number, now: number) => void
  /** Le public se lève jusqu'à cet instant (secondes). */
  cheerUntil: (time: number) => void
  update: (now: number) => void
}

/** Le mur de LED : des lames biseautées, le motif des bandeaux de l'app. */
function ledWall() {
  const width = 0.36
  const height = 0.94
  const skew = 0.2
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, -height / 2)
  shape.lineTo(width / 2, -height / 2)
  shape.lineTo(width / 2 + skew, height / 2)
  shape.lineTo(-width / 2 + skew, height / 2)
  shape.closePath()

  const cells: { x: number; y: number; r: number; base: THREE.Color }[] = []
  for (let row = -5; row <= 6; row++) {
    for (let col = -30; col <= 30; col++) {
      const x = col * 0.56 + row * 0.225
      const y = row * 1.06
      const r = Math.hypot(x, y)
      if (r < EDGE + 0.9) continue
      // Le mur s'éteint vers le bas et les bords : la cible reste le point le plus clair.
      const fade = Math.max(0.14, 1 - r / 13) * (y < -2 ? 0.6 : 1)
      const lit = Math.random()
      const base = new THREE.Color(lit > 0.94 ? '#4a5fb8' : lit > 0.7 ? '#26346f' : '#18214c')
      cells.push({ x, y, r, base: base.multiplyScalar(fade) })
    }
  }

  const mesh = new THREE.InstancedMesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial(),
    cells.length,
  )
  const matrix = new THREE.Matrix4()
  cells.forEach((cell, i) => {
    mesh.setMatrixAt(i, matrix.makeTranslation(cell.x, cell.y, 0))
    mesh.setColorAt(i, cell.base)
  })
  mesh.position.z = -1.7

  const color = new THREE.Color()
  return {
    mesh,
    update: (now: number, waves: Wave[]) => {
      cells.forEach((cell, i) => {
        const breath = 0.86 + 0.14 * Math.sin(now * 0.7 + cell.x * 0.5 - cell.y * 0.35)
        color.copy(cell.base).multiplyScalar(breath)
        for (const wave of waves) {
          const age = now - wave.start
          const distance = (cell.r - EDGE - age * 9) / 0.85
          const glow = Math.exp(-distance * distance - age * 1.5) * wave.strength
          if (glow > 0.01) {
            color.r += wave.color.r * glow
            color.g += wave.color.g * glow
            color.b += wave.color.b * glow
          }
        }
        mesh.setColorAt(i, color)
      })
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}

/** Le cadre lumineux autour de la cible et son rayonnement sur le mur. */
function halo() {
  const group = new THREE.Group()
  const surround = new THREE.Mesh(
    new THREE.RingGeometry(EDGE - 0.01, HALO_RADIUS, 96),
    new THREE.MeshStandardMaterial({ color: '#0b0f22', roughness: 0.8 }),
  )
  surround.position.z = -0.12
  const tube = new THREE.Mesh(
    new THREE.TorusGeometry(HALO_RADIUS + 0.03, 0.035, 10, 128),
    new THREE.MeshBasicMaterial({ color: '#fff3cf' }),
  )
  tube.position.z = -0.08

  const size = 512
  const texture = new THREE.CanvasTexture(
    paint(size, size, (ctx) => {
      const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0)')
      gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0)')
      gradient.addColorStop(0.545, 'rgba(255, 255, 255, 0.5)')
      gradient.addColorStop(0.66, 'rgba(255, 255, 255, 0.16)')
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, size, size)
    }),
  )
  const span = (HALO_RADIUS / 0.545) * 2
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(span, span),
    new THREE.MeshBasicMaterial({
      map: texture,
      color: '#8ea4ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  glow.position.z = -0.5
  group.add(surround, tube, glow)
  return { group, tube: tube.material, glow: glow.material }
}

/** Les faisceaux des projecteurs, accrochés au-dessus du cadre. */
function beams() {
  const texture = new THREE.CanvasTexture(
    paint(128, 512, (ctx) => {
      const image = ctx.createImageData(128, 512)
      for (let y = 0; y < 512; y++) {
        const along = y / 511
        const spread = 0.08 + along * 0.42
        for (let x = 0; x < 128; x++) {
          const across = Math.abs(x / 127 - 0.5) / spread
          const i = (y * 128 + x) * 4
          image.data[i] = 255
          image.data[i + 1] = 255
          image.data[i + 2] = 255
          image.data[i + 3] = 255 * Math.max(0, 1 - across) ** 1.6 * (1 - along) ** 1.3
        }
      }
      ctx.putImageData(image, 0, 0)
    }),
  )
  const geometry = new THREE.PlaneGeometry(3.4, 11)
  geometry.translate(0, -5.5, 0)
  return [
    { x: -7, tilt: 0.42, color: '#7f97ff' },
    { x: -3.2, tilt: 0.2, color: '#ffe9a8' },
    { x: 3.2, tilt: -0.2, color: '#ffe9a8' },
    { x: 7, tilt: -0.42, color: '#7f97ff' },
  ].map(({ x, tilt, color }) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        map: texture,
        color,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    mesh.position.set(x, 6.6, -1.1)
    mesh.rotation.z = tilt
    return { mesh, tilt }
  })
}

/** Une rangée de public à contre-jour, déjà floue dans la texture. */
function crowdRow(tint: string, rim: string, blur: number) {
  const width = 2048
  const height = 384
  const canvas = paint(width, height, (ctx) => {
    ctx.filter = `blur(${blur}px)`
    ctx.lineCap = 'round'
    for (let x = 40; x < width; x += 74 + Math.random() * 34) {
      const top = 165 + Math.random() * 55
      const head = 26 + Math.random() * 6
      const arm = Math.random() > 0.62 ? (Math.random() > 0.5 ? 1 : -1) : 0
      const reach = 52 + Math.random() * 16
      const raise = 40 + Math.random() * 60
      // Deux passes décalées : le liseré que le mur de LED pose sur les épaules.
      for (const [color, lift] of [
        [rim, -5],
        [tint, 0],
      ] as const) {
        const y = top + lift
        ctx.fillStyle = color
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.ellipse(x, y, head * 0.82, head, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(x, y + 105, 56, 72, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillRect(x - 56, y + 100, 112, height)
        if (arm !== 0) {
          ctx.lineWidth = 19
          ctx.beginPath()
          ctx.moveTo(x + arm * 42, y + 80)
          ctx.lineTo(x + arm * reach, y - raise)
          ctx.stroke()
        }
      }
    }
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14, (14 * height) / width),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  )
  mesh.renderOrder = 5
  return mesh
}

export function buildDecor(): Decor {
  const group = new THREE.Group()
  const extras = new THREE.Group()
  group.add(extras)

  const wall = ledWall()
  const frame = halo()
  group.add(wall.mesh, frame.group)

  const lights = beams()
  for (const { mesh } of lights) extras.add(mesh)

  const rows = [
    { mesh: crowdRow('#0a1029', '#4259b5', 4), y: -2.54, z: 4.6, phase: 0 },
    { mesh: crowdRow('#050817', '#2b3a80', 7), y: -2.24, z: 6.4, phase: 1.7 },
  ]
  for (const { mesh, y, z } of rows) {
    mesh.position.set(0, y, z)
    extras.add(mesh)
  }

  let waves: Wave[] = []
  let cheerEnd = 0
  const restTube = new THREE.Color('#fff3cf')
  const restGlow = new THREE.Color('#8ea4ff')

  return {
    group,
    extras,
    pulse: (color, strength, now) => {
      waves.push({ start: now, color: new THREE.Color(color), strength })
    },
    cheerUntil: (time) => {
      cheerEnd = time
    },
    update: (now) => {
      waves = waves.filter((wave) => now - wave.start < 3)
      wall.update(now, waves)

      frame.tube.color.copy(restTube)
      frame.glow.color.copy(restGlow)
      for (const wave of waves) {
        const flash = Math.exp(-(now - wave.start) * 3) * Math.min(1, wave.strength)
        frame.tube.color.lerp(wave.color, flash)
        frame.glow.color.lerp(wave.color, flash)
      }

      if (!extras.visible) return
      lights.forEach(({ mesh, tilt }, i) => {
        mesh.rotation.z = tilt + Math.sin(now * 0.35 + i * 1.4) * 0.07
      })
      const cheer = THREE.MathUtils.clamp(cheerEnd - now, 0, 1)
      for (const { mesh, y, phase } of rows) {
        const jump = Math.abs(Math.sin(now * 7 + phase)) * 0.22 * cheer
        mesh.position.y = y + jump + Math.sin(now * 0.8 + phase) * 0.025
      }
    },
  }
}
