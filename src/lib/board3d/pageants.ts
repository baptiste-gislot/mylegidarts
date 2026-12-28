import * as THREE from 'three'
import type { CrownId, EntranceId } from '@/lib/rewards'
import { buildMotes } from './rooms'
import { paint } from './units'

/** Une mise en scène gagnée : une entrée ou un sacre. */
export type PageantId = EntranceId | CrownId

interface Pageant {
  group: THREE.Group
  textures: THREE.Texture[]
  start: (color: THREE.Color, now: number) => void
  /** `age` : secondes depuis le début ; `light` : version allégée. */
  update: (age: number, now: number, light: boolean) => void
}

const { smoothstep } = THREE.MathUtils

const picture = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
  const texture = new THREE.CanvasTexture(paint(width, height, draw))
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const additive = (map: THREE.Texture, color: THREE.ColorRepresentation = '#ffffff') =>
  new THREE.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

/** La salle est noyée de fumée ; elle s'écarte devant le joueur, prise dans sa couleur. */
function smoke(): Pageant {
  const group = new THREE.Group()
  const texture = picture(256, 256, (ctx) => {
    for (let i = 0; i < 110; i++) {
      const [a, far] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * 86]
      const [x, y, r] = [
        128 + Math.cos(a) * far,
        128 + Math.sin(a) * far * 0.7,
        9 + Math.random() ** 2 * 34,
      ]
      const puff = ctx.createRadialGradient(x, y, 0, x, y, r)
      puff.addColorStop(0, 'rgba(255, 255, 255, 0.13)')
      puff.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = puff
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  const sheet = new THREE.PlaneGeometry(1, 1)
  const clouds = Array.from({ length: 18 }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(sheet, material)
    mesh.renderOrder = 6
    group.add(mesh)
    return {
      mesh,
      material,
      side,
      x: side * (0.3 + Math.random() * 3.4),
      y: -2.2 + Math.random() * 3.6,
      z: 1.2 + (i / 18) * 9.6,
      size: 5 + Math.random() * 3.5,
      spin: (Math.random() - 0.5) * 0.3,
    }
  })
  const pale = new THREE.Color('#dfe6fb')
  return {
    group,
    textures: [texture],
    start: (color) => {
      clouds.forEach(({ material }, i) => {
        material.color.copy(pale).lerp(color, i % 3 === 0 ? 0.45 : 0.1)
      })
    },
    update: (age, _now, light) => {
      clouds.forEach(({ mesh, material, side, x, y, z, size, spin }, i) => {
        mesh.visible = !light || i % 2 === 0
        // Du fond vers la cible : chaque nappe s'écarte quand la caméra l'atteint.
        const parted = smoothstep(age, 0.2 + (1 - z / 11) * 1.7, 1.6 + (1 - z / 11) * 2.2)
        mesh.position.set(x + side * parted * 5.4, y + age * 0.16, z)
        mesh.rotation.z = i + age * spin
        mesh.scale.setScalar(size * (1 + parted * 0.5))
        material.opacity = 0.78 * (1 - parted) * smoothstep(age, 0, 0.25)
      })
    },
  }
}

/** Le tapis rouge, ses cordons, et les photographes de part et d'autre. */
function carpet(): Pageant {
  const group = new THREE.Group()
  const floor = -2.7
  const weave = picture(256, 256, (ctx) => {
    ctx.fillStyle = '#a80f1c'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 90, 90, 0.1)' : 'rgba(40, 0, 6, 0.16)'
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 3)
    }
    ctx.fillStyle = '#f0c052'
    for (const x of [14, 234]) ctx.fillRect(x, 0, 8, 256)
  })
  weave.wrapT = THREE.RepeatWrapping
  weave.repeat.set(1, 8)
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 21),
    new THREE.MeshBasicMaterial({ map: weave }),
  )
  runner.rotation.x = -Math.PI / 2
  runner.position.set(0, floor, 9)
  group.add(runner)

  const gold = new THREE.MeshStandardMaterial({
    color: '#f2c45a',
    metalness: 0.95,
    roughness: 0.24,
    emissive: '#6b430c',
  })
  const velvet = new THREE.MeshStandardMaterial({
    color: '#b3121f',
    roughness: 0.7,
    emissive: '#4a060c',
  })
  const post = new THREE.CylinderGeometry(0.045, 0.045, 1.05, 14)
  const knob = new THREE.SphereGeometry(0.095, 18, 12)
  const foot = new THREE.CylinderGeometry(0.2, 0.24, 0.07, 22)
  const span = 2.1
  const cord = new THREE.TubeGeometry(
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.62, span / 2),
      new THREE.Vector3(0, 0, span),
    ),
    14,
    0.045,
    8,
  )
  for (const x of [-1.75, 1.75]) {
    for (let i = 0; i < 8; i++) {
      const z = 1.6 + i * span
      for (const [shape, y, matter] of [
        [post, 0.54, gold],
        [knob, 1.12, gold],
        [foot, 0.04, gold],
      ] as const) {
        const mesh = new THREE.Mesh(shape, matter)
        mesh.position.set(x, floor + y, z)
        group.add(mesh)
      }
      if (i === 7) continue
      const rope = new THREE.Mesh(cord, velvet)
      rope.position.set(x, floor + 1, z)
      group.add(rope)
    }
  }

  const burst = picture(128, 128, (ctx) => {
    const core = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    core.addColorStop(0, 'rgba(255, 255, 255, 1)')
    core.addColorStop(0.16, 'rgba(255, 255, 255, 0.75)')
    core.addColorStop(1, 'rgba(180, 200, 255, 0)')
    ctx.fillStyle = core
    ctx.fillRect(0, 0, 128, 128)
  })
  // Chacun déclenche une seule fois, jamais deux ensemble.
  const flashes = [0.35, 0.85, 1.3, 1.85, 2.4, 2.9].map((at, i) => {
    const material = additive(burst)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), material)
    const side = i % 2 ? 1 : -1
    mesh.position.set(side * (2.9 + (i % 3) * 0.6), -1.1 + (i % 3) * 0.45, 9.5 - at * 2.7)
    mesh.renderOrder = 6
    group.add(mesh)
    return { at, material }
  })
  return {
    group,
    textures: [weave, burst],
    start: () => {},
    update: (age) => {
      // Une fois le joueur à la ligne de tir, le tapis se retire sous le cadre.
      group.position.y = -5 * smoothstep(age, 3.1, 3.9)
      for (const { at, material } of flashes) {
        const since = age - at
        material.color.setScalar(since < 0 ? 0 : 0.9 * Math.exp(-since * 7))
      }
    },
  }
}

/** Deux batteries de lasers balaient la salle, aux couleurs du vainqueur. */
function lasers(): Pageant {
  const group = new THREE.Group()
  const texture = picture(64, 8, (ctx) => {
    const ray = ctx.createLinearGradient(0, 0, 64, 0)
    ray.addColorStop(0, 'rgba(255, 255, 255, 0)')
    ray.addColorStop(0.36, 'rgba(255, 255, 255, 0.22)')
    ray.addColorStop(0.5, 'rgba(255, 255, 255, 1)')
    ray.addColorStop(0.64, 'rgba(255, 255, 255, 0.22)')
    ray.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = ray
    ctx.fillRect(0, 0, 64, 8)
  })
  const blade = new THREE.PlaneGeometry(0.34, 19)
  blade.translate(0, 9.5, 0)
  const rays = Array.from({ length: 16 }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const rank = Math.floor(i / 2)
    const mesh = new THREE.Mesh(blade, additive(texture))
    // Les uns partent du sol, les autres des cintres ; un quart passe devant la cible.
    const up = rank < 5
    mesh.position.set(side * (up ? 6.6 : 5.6), up ? -4.6 : 5, rank % 4 === 3 ? 2.6 : -0.95)
    mesh.renderOrder = 2
    group.add(mesh)
    return { mesh, side, rank, up }
  })
  const own = new THREE.Color()
  const pale = new THREE.Color('#ffffff')
  return {
    group,
    textures: [texture],
    start: (color) => {
      own.copy(color)
    },
    update: (age, _now, light) => {
      const open = smoothstep(age, 0.15, 1)
      rays.forEach(({ mesh, side, rank, up }) => {
        mesh.visible = !light || rank % 2 === 0
        const fan = (rank % 5) * 0.2 + 0.12
        const sweep = Math.sin(age * 1.15 + rank * 0.55) * 0.3
        const lean = side * (fan + sweep) * open
        mesh.rotation.z = up ? lean : Math.PI - lean
        mesh.scale.y = open
        mesh.material.color
          .copy(own)
          .lerp(pale, rank % 3 === 0 ? 0.55 : 0.08)
          .multiplyScalar(0.95)
      })
    },
  }
}

/** Le sacre des légendes : un soleil d'or se lève derrière la cible, sous une pluie d'or. */
function legends(): Pageant {
  const group = new THREE.Group()
  const sun = (count: number, share: number, color: string) =>
    picture(1024, 1024, (ctx) => {
      ctx.translate(512, 512)
      const reach = ctx.createRadialGradient(0, 0, 150, 0, 0, 512)
      reach.addColorStop(0, color)
      reach.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = reach
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2
        const half = (Math.PI / count) * share * (i % 2 ? 0.5 : 1)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(Math.cos(a - half) * 720, Math.sin(a - half) * 720)
        ctx.lineTo(Math.cos(a + half) * 720, Math.sin(a + half) * 720)
        ctx.fill()
      }
    })
  const images = [
    sun(24, 0.7, 'rgba(255, 196, 70, 0.85)'),
    sun(16, 0.42, 'rgba(255, 240, 190, 0.8)'),
  ]
  const suns = images.map((image, i) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), additive(image))
    mesh.position.z = -1.2 + i * 0.1
    group.add(mesh)
    return mesh
  })
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(2.92, 0.075, 14, 160),
    new THREE.MeshStandardMaterial({
      color: '#ffd76a',
      metalness: 1,
      roughness: 0.18,
      emissive: '#8a5a10',
    }),
  )
  crown.position.z = 0.1
  group.add(crown)
  const rain = buildMotes(
    { move: 'tombe', count: 110, size: 0.12, colors: ['#ffd257', '#fff1bf', '#ffb52e'] },
    false,
  )
  rain.mesh.position.z = 3.2
  rain.mesh.renderOrder = 6
  group.add(rain.mesh)
  return {
    group,
    textures: [...images, rain.texture],
    start: () => {},
    update: (age, now, light) => {
      const rise = smoothstep(age, 0, 1.3)
      suns.forEach((mesh, i) => {
        mesh.rotation.z = now * (i ? -0.14 : 0.1)
        mesh.scale.setScalar(0.4 + rise * 0.6)
        mesh.material.color.setScalar(rise * (0.8 + Math.sin(now * 1.6 + i * 2) * 0.12))
      })
      crown.scale.setScalar(1.7 - 0.7 * (1 - (1 - rise) ** 3))
      crown.rotation.y = (1 - rise) * Math.PI
      rain.mesh.visible = !light
      if (!light) rain.update(now * 2.4)
    },
  }
}

const STAGING: Record<PageantId, () => Pageant> = {
  fumee: smoke,
  tapis: carpet,
  lasers,
  legendes: legends,
}

export interface Pageants {
  group: THREE.Group
  prepare: (id: PageantId) => THREE.Texture[]
  /** Lance cette mise en scène dans la couleur du joueur ; null remballe tout. */
  play: (id: PageantId | null, color: string, now: number) => void
  update: (now: number, light: boolean) => void
}

export function buildPageants(): Pageants {
  const group = new THREE.Group()
  const made = new Map<PageantId, Pageant>()
  const pageantOf = (id: PageantId) => {
    let pageant = made.get(id)
    if (!pageant) {
      pageant = STAGING[id]()
      pageant.group.visible = false
      made.set(id, pageant)
      group.add(pageant.group)
    }
    return pageant
  }
  let running: { pageant: Pageant; start: number } | null = null
  return {
    group,
    prepare: (id) => pageantOf(id).textures,
    play: (id, color, now) => {
      if (running) running.pageant.group.visible = false
      running = null
      if (!id) return
      const pageant = pageantOf(id)
      pageant.start(new THREE.Color(color), now)
      pageant.group.visible = true
      running = { pageant, start: now }
    },
    update: (now, light) => {
      if (running) running.pageant.update(now - running.start, now, light)
    },
  }
}
