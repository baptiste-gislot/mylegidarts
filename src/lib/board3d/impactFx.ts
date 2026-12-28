import * as THREE from 'three'
import type { ImpactId } from '@/lib/rewards'
import { paint } from './units'

/** Un effet dure moins d'une seconde : la fléchette suivante peut déjà partir. */
const FX_S = 0.95
const POOL = 44
const SPRITE = 256

type Ctx = CanvasRenderingContext2D

/** Une particule, dans le plan de la cible ; `z` la rapproche de la salle. */
interface Bit {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  width: number
  height: number
  turn: number
  spin: number
  color: THREE.Color
  /** Début et durée de vie, en secondes depuis l'impact. */
  born: number
  life: number
  /** Son côté, tiré une fois pour toutes. */
  whim: number
}

interface Fx {
  /** Additif : ça éclaire. Sinon, ça se voit aussi sur une zone claire. */
  shines: boolean
  sprite: (ctx: Ctx) => void
  spawn: () => Partial<Bit>[]
  /** Fait vivre une particule ; rend sa taille, 0 pour la cacher. */
  move: (bit: Bit, age: number, delta: number) => number
}

const between = (a: number, b: number) => a + Math.random() * (b - a)
const pick = (colors: string[]) =>
  new THREE.Color(colors[Math.floor(Math.random() * colors.length)])
/** Toujours autour de la pointe, jamais dessus : la fléchette reste visible. */
const outward = (speed: number, from = 0.1): Partial<Bit> => {
  const a = Math.random() * Math.PI * 2
  return {
    x: Math.cos(a) * from,
    y: Math.sin(a) * from,
    z: 0.04,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    turn: a,
  }
}
const many = (count: number, make: (i: number) => Partial<Bit>) =>
  Array.from({ length: count }, (_, i) => make(i))

/** Avance, tombe, freine. */
function fly(bit: Bit, delta: number, gravity: number, drag: number) {
  const slow = Math.exp(-drag * delta)
  bit.vx *= slow
  bit.vy = bit.vy * slow - gravity * delta
  bit.vz *= slow
  bit.x += bit.vx * delta
  bit.y += bit.vy * delta
  bit.z = Math.max(0.03, bit.z + bit.vz * delta)
}
const fade = (age: number, from = 0.5) => 1 - THREE.MathUtils.smoothstep(age, from, 1)

const softDot = (ctx: Ctx) => {
  const dot = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  dot.addColorStop(0, 'rgba(255, 255, 255, 1)')
  dot.addColorStop(0.3, 'rgba(255, 255, 255, 0.85)')
  dot.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = dot
  ctx.fillRect(0, 0, 64, 64)
}
const block = (ctx: Ctx) => {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(4, 4, 56, 56)
}

/** L'éclair descend du haut de la salle en se brisant, avec deux branches. */
function bolt(): Partial<Bit>[] {
  const bits: Partial<Bit>[] = []
  const run = (x: number, y: number, toX: number, toY: number, steps: number, wide: number) => {
    let [px, py] = [x, y]
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const jitter = i === steps ? 0 : 0.24
      const nx = x + (toX - x) * t + between(-jitter, jitter)
      const ny = y + (toY - y) * t
      bits.push({
        x: (px + nx) / 2,
        y: (py + ny) / 2,
        z: 0.05,
        width: Math.hypot(nx - px, ny - py) * 1.16,
        height: wide,
        turn: Math.atan2(ny - py, nx - px),
        color: new THREE.Color('#ffffff'),
        life: 0.5,
      })
      if (steps > 8 && (i === 5 || i === 9)) {
        run(
          nx,
          ny,
          nx + between(0.5, 1) * (i === 5 ? 1 : -1),
          ny - between(0.5, 0.9),
          4,
          wide * 0.5,
        )
      }
      ;[px, py] = [nx, ny]
    }
  }
  run(between(-0.9, 0.9), 4.6, 0, 0.06, 14, 0.17)
  return bits
}

const FX: Record<ImpactId, Fx> = {
  etincelles: {
    shines: true,
    sprite: softDot,
    spawn: () =>
      many(34, () => ({
        ...outward(between(1.6, 4.6)),
        vz: between(0.4, 2.4),
        width: between(0.12, 0.26),
        height: 0.028,
        color: pick(['#ffd257', '#ffedb0', '#ff9a2e']),
        life: between(0.4, 0.85),
      })),
    move: (bit, age, delta) => {
      fly(bit, delta, 5.5, 1.8)
      // L'étincelle s'étire dans le sens où elle file.
      bit.turn = Math.atan2(bit.vy, bit.vx)
      return fade(age, 0.35)
    },
  },
  petales: {
    shines: false,
    sprite: (ctx) => {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.moveTo(32, 3)
      ctx.bezierCurveTo(62, 18, 54, 52, 32, 61)
      ctx.bezierCurveTo(10, 52, 2, 18, 32, 3)
      ctx.fill()
      ctx.fillStyle = 'rgba(190, 60, 110, 0.28)'
      ctx.fillRect(31, 14, 2, 40)
    },
    spawn: () =>
      many(26, () => ({
        ...outward(between(1.6, 4), 0.16),
        vz: between(0.2, 0.9),
        width: between(0.11, 0.17),
        height: between(0.15, 0.22),
        spin: between(-5, 5),
        color: pick(['#ff9fc4', '#ffc7dc', '#ff7dac', '#fff0f5']),
        life: between(0.75, 0.95),
      })),
    move: (bit, age, delta) => {
      fly(bit, delta, 1.3, 2.6)
      bit.x += Math.sin(age * 9 + bit.whim * 6) * delta * 0.5
      return fade(age, 0.65)
    },
  },
  foudre: {
    shines: false,
    sprite: (ctx) => {
      const core = ctx.createLinearGradient(0, 0, 0, 64)
      core.addColorStop(0, 'rgba(60, 80, 255, 0)')
      core.addColorStop(0.3, 'rgba(70, 96, 255, 0.85)')
      core.addColorStop(0.42, 'rgba(255, 255, 255, 1)')
      core.addColorStop(0.58, 'rgba(255, 255, 255, 1)')
      core.addColorStop(0.7, 'rgba(70, 96, 255, 0.85)')
      core.addColorStop(1, 'rgba(60, 80, 255, 0)')
      ctx.fillStyle = core
      ctx.fillRect(0, 0, 64, 64)
    },
    spawn: () => [
      ...bolt(),
      ...many(12, () => ({
        ...outward(between(1.4, 3), 0.08),
        width: between(0.1, 0.2),
        height: 0.05,
        color: pick(['#dfeaff', '#8fb4ff']),
        life: between(0.3, 0.55),
      })),
    ],
    move: (bit, age, delta) => {
      if (bit.vx !== 0 || bit.vy !== 0) {
        fly(bit, delta, 0, 3)
        return fade(age, 0.3)
      }
      // Un seul sursaut de lumière : pas de clignotement.
      return age < 0.16 ? 1 : 0.85 * fade(age, 0.3)
    },
  },
  onde: {
    shines: true,
    sprite: (ctx) => {
      const ring = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
      ring.addColorStop(0.72, 'rgba(255, 255, 255, 0)')
      ring.addColorStop(0.93, 'rgba(255, 255, 255, 0.55)')
      ring.addColorStop(0.97, 'rgba(255, 255, 255, 1)')
      ring.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = ring
      ctx.fillRect(0, 0, 64, 64)
    },
    spawn: () =>
      many(3, (i) => ({
        z: 0.03,
        width: 1,
        height: 1,
        color: new THREE.Color(['#ffffff', '#7fd4ff', '#5f7dff'][i]),
        born: i * 0.13,
        life: 0.68,
      })),
    move: (bit, age) => {
      const reach = 0.2 + 2.9 * (1 - (1 - age) ** 3)
      bit.width = reach
      bit.height = reach
      return 0.7 * fade(age, 0.05)
    },
  },
  confettis: {
    shines: false,
    sprite: block,
    spawn: () =>
      many(40, () => ({
        ...outward(between(1.6, 4.2), 0.12),
        vz: between(0.4, 2),
        width: between(0.07, 0.12),
        height: between(0.04, 0.07),
        spin: between(-16, 16),
        color: pick(['#ffd23f', '#ff4f5e', '#3fd07f', '#3fa7ff', '#c77dff', '#ffffff']),
        life: between(0.7, 0.95),
      })),
    move: (bit, age, delta) => {
      fly(bit, delta, 4, 3)
      return fade(age, 0.7)
    },
  },
  pixels: {
    shines: false,
    sprite: block,
    spawn: () =>
      many(30, () => {
        const size = [0.08, 0.08, 0.12, 0.16][Math.floor(Math.random() * 4)]
        return {
          ...outward(between(1.2, 3.4), 0.14),
          turn: 0,
          width: size,
          height: size,
          color: pick(['#12d5ea', '#ff2f9e', '#f7ff5c', '#7dff6a']),
          life: between(0.5, 0.9),
        }
      }),
    move: (bit, age, delta) => {
      fly(bit, delta, 2.4, 1.6)
      // Une taille par palier, comme un vieux jeu.
      return Math.ceil(fade(age, 0.4) * 3) / 3
    },
  },
  encre: {
    shines: false,
    sprite: (ctx) => {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * Math.PI * 2
        const r = 24 + Math.sin(a * 5) * 3.5 + Math.sin(a * 3 + 1) * 3
        ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r)
      }
      ctx.fill()
    },
    spawn: () =>
      many(26, (i) => {
        const near = i < 9
        const size = near ? between(0.16, 0.3) : between(0.04, 0.11)
        return {
          ...outward(near ? between(1.4, 2.2) : between(2.4, 5), 0.16),
          z: 0.02 + i * 0.0006,
          width: size,
          height: size * between(0.8, 1.2),
          color: pick(['#2a1fb8', '#3a2bd8', '#1c1478']),
          life: between(0.7, 0.95),
        }
      }),
    // La goutte s'écrase et s'arrête net, puis sèche.
    move: (bit, age, delta) => {
      fly(bit, delta, 0, 11)
      return Math.min(1, age * 9) * fade(age, 0.6)
    },
  },
  lucioles: {
    shines: true,
    sprite: softDot,
    spawn: () =>
      many(16, () => ({
        ...outward(between(0.5, 1.5), 0.12),
        vz: between(0.2, 0.8),
        width: 0.13,
        height: 0.13,
        color: pick(['#d9ff6a', '#f6ffb0', '#9dff7a']),
        life: between(0.75, 0.95),
      })),
    move: (bit, age, delta) => {
      fly(bit, delta, -1.5, 1.4)
      // Elles s'en vont en vrille.
      const swirl = age * 10 + bit.whim * 6
      bit.x += Math.cos(swirl) * delta * 1.3
      bit.y += Math.sin(swirl) * delta * 0.9
      return (0.75 + 0.25 * Math.sin(age * 18 + bit.whim * 9)) * fade(age, 0.55)
    },
  },
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

function buildEffect(id: ImpactId) {
  const { shines, sprite, spawn, move } = FX[id]
  const texture = new THREE.CanvasTexture(
    paint(SPRITE, SPRITE, (ctx) => {
      // Les dessins se font sur 64 de côté.
      ctx.scale(SPRITE / 64, SPRITE / 64)
      sprite(ctx)
    }),
  )
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: shines ? THREE.AdditiveBlending : THREE.NormalBlending,
    }),
    POOL,
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  mesh.visible = false
  const white = new THREE.Color('#ffffff')
  for (let i = 0; i < POOL; i++) {
    mesh.setMatrixAt(i, HIDDEN)
    mesh.setColorAt(i, white)
  }

  let bits: Bit[] = []
  let start = 0
  let last = 0
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const axis = new THREE.Vector3(0, 0, 1)
  const shade = new THREE.Color()

  return {
    mesh,
    texture,
    fire: (x: number, y: number, now: number, light: boolean) => {
      const made = spawn()
      // Sur un poste à la peine, une particule sur deux suffit, sauf pour l'éclair et l'onde.
      const kept = light && id !== 'foudre' && id !== 'onde' ? made.filter((_, i) => i % 2) : made
      bits = kept.slice(0, POOL).map((bit) => ({
        x: 0,
        y: 0,
        z: 0.04,
        vx: 0,
        vy: 0,
        vz: 0,
        width: 0.1,
        height: 0.1,
        turn: 0,
        spin: 0,
        color: white,
        born: 0,
        life: 0.6,
        whim: Math.random(),
        ...bit,
      }))
      mesh.position.set(x, y, 0)
      mesh.visible = true
      start = now
      last = now
    },
    update: (now: number) => {
      if (!mesh.visible) return
      const delta = Math.min(0.05, now - last)
      last = now
      const age = now - start
      if (age > FX_S) {
        mesh.visible = false
        return
      }
      for (let i = 0; i < POOL; i++) {
        const bit = bits[i]
        const lived = bit ? (age - bit.born) / bit.life : 1
        if (!bit || lived < 0 || lived >= 1) {
          mesh.setMatrixAt(i, HIDDEN)
          continue
        }
        const size = move(bit, lived, delta)
        bit.turn += bit.spin * delta
        // Un éclat s'éteint en perdant sa lumière, un objet en rétrécissant.
        const span = shines ? 1 : size
        position.set(bit.x, bit.y, bit.z)
        rotation.setFromAxisAngle(axis, bit.turn)
        scale.set(bit.width * span, bit.height * span, 1)
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale))
        mesh.setColorAt(i, shines ? shade.copy(bit.color).multiplyScalar(size) : bit.color)
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}

export interface ImpactFx {
  group: THREE.Group
  prepare: (id: ImpactId) => THREE.Texture
  /** Part de la pointe de la fléchette, en unités de scène. `light` : version allégée. */
  fire: (id: ImpactId, x: number, y: number, now: number, light: boolean) => void
  update: (now: number) => void
}

export function buildImpactFx(): ImpactFx {
  const group = new THREE.Group()
  const effects = new Map<ImpactId, ReturnType<typeof buildEffect>>()
  const effectOf = (id: ImpactId) => {
    let effect = effects.get(id)
    if (!effect) {
      effect = buildEffect(id)
      effects.set(id, effect)
      group.add(effect.mesh)
    }
    return effect
  }
  return {
    group,
    prepare: (id) => effectOf(id).texture,
    fire: (id, x, y, now, light) => effectOf(id).fire(x, y, now, light),
    update: (now) => {
      for (const effect of effects.values()) effect.update(now)
    },
  }
}
