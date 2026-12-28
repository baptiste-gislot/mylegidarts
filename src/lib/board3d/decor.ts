import * as THREE from 'three'
import type { Mood } from '@/lib/calendar'
import { BOARD_MM } from '@/lib/realBoard'
import type { BoardId } from '@/lib/rewards'
import { buildRoom, type Lights, type Room } from './rooms'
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
  /** Projecteurs, public et poussières : la part du décor que les réglages allégés retirent. */
  showExtras: (on: boolean) => void
  /** Fabrique d'avance la salle d'une cible, et rend ses images à charger. */
  prepare: (board: BoardId) => THREE.Texture[]
  /** Passe dans la salle de cette cible ; null rend le plateau. */
  dress: (board: BoardId | null) => Room | null
  /** Le public laisse la place à une mise en scène. */
  hideCrowd: (hidden: boolean) => void
  /** La salle, éteinte (0) ou allumée (1). */
  dim: (share: number) => void
  /** Une onde de lumière part de la cible et traverse le mur de LED. */
  pulse: (color: string, strength: number, now: number) => void
  /** Le public se lève jusqu'à cet instant (secondes). */
  cheerUntil: (time: number) => void
  update: (now: number) => void
}

/** Les couleurs du plateau ; les lames du mur, de la plus vive à la plus sourde. */
interface Palette extends Lights {
  wall: [string, string, string]
}

const STUDIO: Palette = {
  wall: ['#4a5fb8', '#26346f', '#18214c'],
  frame: '#0b0f22',
  tube: '#fff3cf',
  glow: '#8ea4ff',
  beams: ['#7f97ff', '#ffe9a8'],
}

const PALETTES: Partial<Record<Mood, Palette>> = {
  halloween: {
    wall: ['#c25a12', '#4a2166', '#25123d'],
    frame: '#0b0f22',
    tube: '#ffa04d',
    glow: '#ff7a1f',
    beams: ['#a85cff', '#ff9a3d'],
  },
  poisson: {
    wall: ['#2f9bb3', '#14566f', '#0c3550'],
    frame: '#0b0f22',
    tube: '#c8fbff',
    glow: '#4fd6e8',
    beams: ['#6fe3f2', '#b9fff0'],
  },
  'vendredi-13': {
    wall: ['#8e1f2c', '#3d1428', '#1f0e22'],
    frame: '#0b0f22',
    tube: '#ff8d7a',
    glow: '#e5383b',
    beams: ['#e5383b', '#8a6bff'],
  },
}

/** Ce qui passe derrière la cible, et comment. */
const DRIFTERS: Partial<Record<Mood, { glyph: string; count: number; size: number }>> = {
  noel: { glyph: '', count: 90, size: 0.13 },
  halloween: { glyph: '🦇', count: 7, size: 0.62 },
  poisson: { glyph: '🐟', count: 9, size: 0.6 },
}

/** Flocons, chauves-souris ou poissons : ils passent entre le mur et la cible. */
function drifters(mood: Mood) {
  const kind = DRIFTERS[mood]
  if (!kind) return null
  const emoji = getComputedStyle(document.body).getPropertyValue('--font-emoji').trim()
  const texture = new THREE.CanvasTexture(
    paint(128, 128, (ctx) => {
      if (kind.glyph) {
        ctx.font = `96px ${emoji || 'sans-serif'}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(kind.glyph, 64, 68)
        if (mood === 'halloween') {
          // L'emoji est brun sombre : seule sa silhouette, claire, se détache du mur.
          ctx.globalCompositeOperation = 'source-in'
          ctx.fillStyle = '#e2b8ff'
          ctx.fillRect(0, 0, 128, 128)
        }
        return
      }
      const flake = ctx.createRadialGradient(64, 64, 0, 64, 64, 60)
      flake.addColorStop(0, 'rgba(255, 255, 255, 1)')
      flake.addColorStop(0.45, 'rgba(255, 255, 255, 0.75)')
      flake.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = flake
      ctx.fillRect(0, 0, 128, 128)
    }),
  )
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    kind.count,
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  const flock = Array.from({ length: kind.count }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 0.7 + Math.random() * 0.6,
    size: kind.size * (0.7 + Math.random() * 0.6),
    phase: Math.random() * Math.PI * 2,
  }))
  const width = 17
  const height = 9
  const matrix = new THREE.Matrix4()
  const update = (now: number) => {
    flock.forEach((one, i) => {
      const sway = Math.sin(now * 0.9 * one.speed + one.phase)
      if (mood === 'noel') {
        const fallen = (one.y + (now * one.speed) / 16) % 1
        matrix.makeScale(one.size, one.size, 1)
        matrix.setPosition((one.x - 0.5) * width + sway * 0.3, (0.5 - fallen) * height, -1.05)
      } else {
        // Les deux emojis regardent à gauche : ils avancent dans ce sens.
        const crossed = (one.x + (now * one.speed) / 22) % 1
        const flap = mood === 'halloween' ? 0.8 + 0.2 * Math.sin(now * 11 * one.speed) : 1
        matrix.makeScale(one.size * flap, one.size, 1)
        matrix.setPosition(
          (0.5 - crossed) * width,
          (one.y - 0.5) * height * 0.85 + sway * 0.35,
          -1.05,
        )
      }
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

/** Le mur de LED : des lames biseautées, le motif des bandeaux de l'app. */
function ledWall(tones: Palette['wall']) {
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
      const base = new THREE.Color(tones[lit > 0.94 ? 0 : lit > 0.7 ? 1 : 2])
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
    update: (now: number, waves: Wave[], dim: number) => {
      cells.forEach((cell, i) => {
        const breath = 0.86 + 0.14 * Math.sin(now * 0.7 + cell.x * 0.5 - cell.y * 0.35)
        color.copy(cell.base).multiplyScalar(breath * dim)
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
function halo(colors: Palette) {
  const group = new THREE.Group()
  const surround = new THREE.Mesh(
    new THREE.RingGeometry(EDGE - 0.01, HALO_RADIUS, 96),
    new THREE.MeshStandardMaterial({ color: colors.frame, roughness: 0.8 }),
  )
  surround.position.z = -0.12
  const tube = new THREE.Mesh(
    new THREE.TorusGeometry(HALO_RADIUS + 0.03, 0.035, 10, 128),
    new THREE.MeshBasicMaterial({ color: colors.tube }),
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
      color: colors.glow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  glow.position.z = -0.5
  group.add(surround, tube, glow)
  return { group, surround: surround.material, tube: tube.material, glow: glow.material }
}

/** L'onde d'un impact, dans une salle sans mur de LED : un anneau de lumière qui s'ouvre. */
function ripples() {
  const texture = new THREE.CanvasTexture(
    paint(256, 256, (ctx) => {
      const ring = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
      ring.addColorStop(0.62, 'rgba(255, 255, 255, 0)')
      ring.addColorStop(0.86, 'rgba(255, 255, 255, 0.7)')
      ring.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = ring
      ctx.fillRect(0, 0, 256, 256)
    }),
  )
  const group = new THREE.Group()
  const sheet = new THREE.PlaneGeometry(2, 2)
  const rings = Array.from({ length: 3 }, () => {
    const ring = new THREE.Mesh(
      sheet,
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    ring.position.z = -1.5
    group.add(ring)
    return ring
  })
  return {
    group,
    update: (now: number, waves: Wave[]) => {
      const latest = waves.slice(-rings.length)
      rings.forEach((ring, i) => {
        const wave = latest[i]
        ring.visible = wave !== undefined
        if (!wave) return
        const age = now - wave.start
        ring.scale.setScalar(EDGE + age * 9)
        ring.material.color
          .copy(wave.color)
          .multiplyScalar(Math.exp(-age * 2) * Math.min(1, wave.strength) * 0.6)
      })
    },
  }
}

/** Les faisceaux des projecteurs, accrochés au-dessus du cadre. */
function beams([outer, inner]: Palette['beams']) {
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
    { x: -7, tilt: 0.42, color: outer },
    { x: -3.2, tilt: 0.2, color: inner },
    { x: 3.2, tilt: -0.2, color: inner },
    { x: 7, tilt: -0.42, color: outer },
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

const CROWD = { width: 2048, height: 384 }

/** Une rangée de public à contre-jour, déjà floue dans la texture. */
function crowdTexture(tint: string, rim: string, blur: number) {
  const { width, height } = CROWD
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
  return texture
}

function crowdRow(map: THREE.Texture) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14, (14 * CROWD.height) / CROWD.width),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  mesh.renderOrder = 5
  return mesh
}

/** La guirlande de Noël alterne ces deux teintes sur le cadre. */
const GARLAND = ['#ff5a52', '#3fd07f'].map((color) => new THREE.Color(color))

export function buildDecor(mood: Mood | null): Decor {
  const palette = (mood && PALETTES[mood]) ?? STUDIO
  const group = new THREE.Group()
  const extras = new THREE.Group()
  group.add(extras)

  const wall = ledWall(palette.wall)
  const frame = halo(palette)
  group.add(wall.mesh, frame.group)

  const lights = beams(palette.beams)
  const echo = ripples()
  echo.group.visible = false
  group.add(echo.group)
  for (const { mesh } of lights) extras.add(mesh)
  const flock = mood && drifters(mood)
  if (flock) extras.add(flock.mesh)

  const cool = [crowdTexture('#0a1029', '#4259b5', 4), crowdTexture('#050817', '#2b3a80', 7)]
  const rows = [
    { mesh: crowdRow(cool[0]), y: -2.54, z: 4.6, phase: 0 },
    { mesh: crowdRow(cool[1]), y: -2.24, z: 6.4, phase: 1.7 },
  ]
  /** Le même public, à la lueur des lampes et des torches. */
  let warm: THREE.Texture[] | null = null
  const crowdOf = (kind: Room['crowd']) => {
    if (kind !== 'chaud') return cool
    warm ??= [crowdTexture('#140a06', '#96602c', 4), crowdTexture('#0a0503', '#5c3516', 7)]
    return warm
  }
  for (const { mesh, y, z } of rows) {
    mesh.position.set(0, y, z)
    extras.add(mesh)
  }

  let waves: Wave[] = []
  let cheerEnd = 0
  let dimmed = 1
  const restTube = new THREE.Color(palette.tube)
  const restGlow = new THREE.Color(palette.glow)

  /** Les salles déjà construites : on n'en allume qu'une à la fois. */
  const rooms = new Map<BoardId, Room>()
  let room: Room | null = null
  const roomOf = (board: BoardId) => {
    let made = rooms.get(board)
    if (!made) {
      made = buildRoom(board)
      made.group.visible = false
      made.extras.visible = extras.visible
      rooms.set(board, made)
      group.add(made.group)
    }
    return made
  }

  return {
    group,
    showExtras: (on) => {
      extras.visible = on
      for (const made of rooms.values()) made.extras.visible = on
    },
    prepare: (board) => {
      const { textures, crowd } = roomOf(board)
      return crowd ? [...textures, ...crowdOf(crowd)] : textures
    },
    dress: (board) => {
      const next = board && roomOf(board)
      if (room) room.group.visible = false
      if (next) next.group.visible = true
      room = next
      wall.mesh.visible = !next
      echo.group.visible = next !== null
      if (flock) flock.mesh.visible = !next
      rows.forEach(({ mesh }, i) => {
        mesh.visible = !next || next.crowd !== undefined
        mesh.material.map = crowdOf(next?.crowd)[i]
      })
      const { frame: ring, tube, glow, beams: tones } = next?.lights ?? palette
      frame.surround.color.set(ring)
      restTube.set(tube)
      restGlow.set(glow)
      lights.forEach(({ mesh }, i) => {
        mesh.material.color.set(tones[i === 0 || i === 3 ? 0 : 1])
      })
      return next
    },
    hideCrowd: (hidden) => {
      for (const { mesh } of rows) mesh.position.x = hidden ? 60 : 0
    },
    dim: (share) => {
      dimmed = share
    },
    pulse: (color, strength, now) => {
      waves.push({ start: now, color: new THREE.Color(color), strength })
    },
    cheerUntil: (time) => {
      cheerEnd = time
    },
    update: (now) => {
      waves = waves.filter((wave) => now - wave.start < 3)
      if (room) {
        const heat = waves.reduce(
          (sum, wave) => sum + Math.exp(-(now - wave.start) * 2.6) * wave.strength,
          0,
        )
        room.update(now, Math.min(1.2, heat), dimmed)
        echo.update(now, waves)
      } else wall.update(now, waves, dimmed)

      frame.tube.color.copy(restTube)
      frame.glow.color.copy(restGlow)
      // Dans la salle d'un joueur, l'habillage du jour s'efface.
      const dressing = room ? null : mood
      if (dressing === 'noel') {
        // Un passage franc : à mi-chemin, rouge et vert donnent du marron.
        const share = THREE.MathUtils.smoothstep(Math.sin(now * 1.1), -0.12, 0.12)
        frame.tube.color.lerpColors(GARLAND[0], GARLAND[1], share)
        frame.glow.color.copy(frame.tube.color)
      } else if (dressing === 'vendredi-soir') {
        frame.tube.color.setHSL((now * 0.05) % 1, 0.9, 0.7)
        frame.glow.color.setHSL((now * 0.05 + 0.12) % 1, 0.85, 0.6)
      } else if (dressing === 'vendredi-13' && Math.sin(now * 0.9) > 0.97) {
        // Un faux contact, de loin en loin.
        frame.tube.color.multiplyScalar(0.25)
        frame.glow.color.multiplyScalar(0.25)
      }
      for (const wave of waves) {
        const flash = Math.exp(-(now - wave.start) * 3) * Math.min(1, wave.strength)
        frame.tube.color.lerp(wave.color, flash)
        frame.glow.color.lerp(wave.color, flash)
      }
      frame.tube.color.multiplyScalar(dimmed)
      frame.glow.color.multiplyScalar(dimmed)

      if (!extras.visible) return
      lights.forEach(({ mesh, tilt }, i) => {
        const swing = dressing === 'vendredi-soir' ? 0.24 : 0.07
        mesh.rotation.z = tilt + Math.sin(now * 0.35 + i * 1.4) * swing
        mesh.material.opacity = 0.24 * dimmed
        if (dressing === 'vendredi-soir')
          mesh.material.color.setHSL((now * 0.05 + i * 0.22) % 1, 0.9, 0.7)
      })
      if (!room) flock?.update(now)
      const cheer = THREE.MathUtils.clamp(cheerEnd - now, 0, 1)
      for (const { mesh, y, phase } of rows) {
        const jump = Math.abs(Math.sin(now * 7 + phase)) * 0.22 * cheer
        mesh.position.y = y + jump + Math.sin(now * 0.8 + phase) * 0.025
      }
    },
  }
}
