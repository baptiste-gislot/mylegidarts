import * as THREE from 'three'
import type { BoardId } from '@/lib/rewards'
import { paintRoom } from './roomArt'
import { ROOM } from './roomBrush'
import { paint } from './units'

/** Les couleurs d'un décor : cadre de la cible, rayonnement, projecteurs de scène. */
export interface Lights {
  /** Le large anneau sombre entre la cible et le tube lumineux. */
  frame: string
  tube: string
  glow: string
  beams: [string, string]
}

/** Des poussières dans l'air : braises qui montent, neige qui tombe, étoiles qui flottent. */
export interface Motes {
  move: 'monte' | 'tombe' | 'flotte'
  count: number
  size: number
  colors: string[]
}

interface RoomLook {
  /** La teinte où le fond se perd, au-delà des murs. */
  dusk: string
  lights: Lights
  /** Le projecteur de la cible et la lumière ambiante, 1 pour celle du plateau. */
  key: { color: string; power: number }
  ambient: number
  motes: Motes
  /** Le public a sa place dans la salle : à contre-jour bleu, ou à la lueur des flammes. */
  crowd?: 'bleu' | 'chaud'
  /** Combien la salle respire au repos, de 0 (fixe) à 1 (des flammes). */
  flicker: number
}

const LOOKS: Record<BoardId, RoomLook> = {
  laiton: {
    dusk: '#0d0805',
    lights: { frame: '#24160b', tube: '#ffd48a', glow: '#d99a3e', beams: ['#ffca7a', '#ffe6b0'] },
    key: { color: '#ffe9c4', power: 1 },
    ambient: 1.5,
    motes: { move: 'flotte', count: 34, size: 0.05, colors: ['#ffdc96', '#c99244'] },
    flicker: 0.15,
  },
  volcan: {
    dusk: '#0a0506',
    lights: { frame: '#170c0c', tube: '#ff9a4a', glow: '#ff4a12', beams: ['#ff5a1c', '#ffa04a'] },
    key: { color: '#ffe0c4', power: 1 },
    ambient: 1,
    motes: { move: 'monte', count: 80, size: 0.075, colors: ['#ff7a1c', '#ffc04a', '#ff4210'] },
    flicker: 0.6,
  },
  horlogerie: {
    dusk: '#060b18',
    lights: { frame: '#0c1730', tube: '#f0f5ff', glow: '#8fb2ff', beams: ['#a9c2ff', '#ffffff'] },
    key: { color: '#f4f7ff', power: 1 },
    ambient: 1.5,
    motes: { move: 'flotte', count: 0, size: 0, colors: ['#ffffff'] },
    flicker: 0.05,
  },
  montagne: {
    dusk: '#0b1531',
    lights: { frame: '#13233d', tube: '#fff4e6', glow: '#ffb48f', beams: ['#ffc4a4', '#cfe0ff'] },
    key: { color: '#fff1e2', power: 1 },
    ambient: 1.15,
    motes: { move: 'tombe', count: 90, size: 0.085, colors: ['#ffffff', '#dcecff'] },
    flicker: 0.05,
  },
  pub: {
    dusk: '#0d0604',
    lights: { frame: '#2a160c', tube: '#ffdc98', glow: '#ff9c42', beams: ['#ffb45c', '#ffd896'] },
    key: { color: '#ffe8c0', power: 1 },
    ambient: 1.1,
    motes: { move: 'flotte', count: 30, size: 0.04, colors: ['#ffe2a8'] },
    crowd: 'chaud',
    flicker: 0.12,
  },
  arene: {
    dusk: '#160905',
    lights: { frame: '#2c180d', tube: '#ffcf80', glow: '#ff8a34', beams: ['#ffb060', '#ffe0a8'] },
    key: { color: '#ffe6c0', power: 1.05 },
    ambient: 1.15,
    motes: { move: 'monte', count: 40, size: 0.05, colors: ['#ffce84', '#ff9440'] },
    crowd: 'chaud',
    flicker: 1,
  },
  arcade: {
    dusk: '#04020e',
    lights: { frame: '#0e0730', tube: '#7df4ff', glow: '#ff3fae', beams: ['#29e3f2', '#ff5fb8'] },
    key: { color: '#f2eaff', power: 0.95 },
    ambient: 1.2,
    motes: { move: 'monte', count: 36, size: 0.07, colors: ['#29e3f2', '#ff5fb8', '#f7ff5c'] },
    flicker: 0.35,
  },
  finale: {
    dusk: '#040a26',
    lights: { frame: '#0b1a4e', tube: '#ffe7a6', glow: '#ffc24a', beams: ['#ffd98a', '#9db8ff'] },
    key: { color: '#fff3da', power: 1.08 },
    ambient: 1.45,
    motes: { move: 'tombe', count: 70, size: 0.08, colors: ['#ffd977', '#fff3cf', '#7fa6ff'] },
    crowd: 'bleu',
    flicker: 0.2,
  },
  espace: {
    dusk: '#030209',
    lights: { frame: '#0c0a26', tube: '#d9d2ff', glow: '#7a5cff', beams: ['#8a7aff', '#6fd6ff'] },
    key: { color: '#f3f0ff', power: 0.98 },
    ambient: 1.2,
    motes: { move: 'flotte', count: 60, size: 0.05, colors: ['#ffffff', '#cbbcff', '#9fe8ff'] },
    flicker: 0.25,
  },
  arrakis: {
    dusk: '#160805',
    lights: { frame: '#2a160c', tube: '#ffd08a', glow: '#ff9a3c', beams: ['#ffb45c', '#ffdca4'] },
    key: { color: '#ffe8c8', power: 1 },
    ambient: 1.2,
    motes: { move: 'flotte', count: 90, size: 0.055, colors: ['#ffb04a', '#ff7a2a', '#ffe0a0'] },
    flicker: 0.1,
  },
  poudlard: {
    dusk: '#080611',
    lights: { frame: '#1c1420', tube: '#ffdf9c', glow: '#ffb04a', beams: ['#ffcf80', '#9fb4ff'] },
    key: { color: '#ffeccc', power: 1 },
    ambient: 1.2,
    motes: { move: 'flotte', count: 26, size: 0.04, colors: ['#ffe6a8', '#cfdcff'] },
    flicker: 0.5,
  },
}

export interface Room extends RoomLook {
  group: THREE.Group
  /** Ce qui vole dans la salle : le premier retiré quand le poste peine. */
  extras: THREE.Group
  /** Les images à charger d'avance dans la carte graphique. */
  textures: THREE.Texture[]
  /** `heat` : l'élan du dernier impact ; `dim` : la salle allumée (1) ou éteinte (0). */
  update: (now: number, heat: number, dim: number) => void
}

const image = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
  const texture = new THREE.CanvasTexture(paint(width, height, draw))
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** L'espace où volent les poussières, devant le mur et derrière la cible. */
const AIR = { width: 17, height: 9.5, z: -1.05 }

export function buildMotes({ move, count, size, colors }: Motes, square: boolean) {
  const texture = image(64, 64, (ctx) => {
    if (square) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(10, 10, 44, 44)
      return
    }
    const soft = ctx.createRadialGradient(32, 32, 0, 32, 32, 31)
    soft.addColorStop(0, 'rgba(255, 255, 255, 1)')
    soft.addColorStop(0.35, 'rgba(255, 255, 255, 0.8)')
    soft.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = soft
    ctx.fillRect(0, 0, 64, 64)
  })
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: move === 'tombe' ? THREE.NormalBlending : THREE.AdditiveBlending,
    }),
    count,
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  const flock = Array.from({ length: count }, (_, i) => {
    mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]))
    return {
      x: Math.random(),
      y: Math.random(),
      speed: 0.6 + Math.random() * 0.8,
      size: size * (0.6 + Math.random() * 0.9),
      phase: Math.random() * Math.PI * 2,
    }
  })
  const matrix = new THREE.Matrix4()
  const update = (now: number) => {
    flock.forEach((one, i) => {
      const sway = Math.sin(now * 0.8 * one.speed + one.phase)
      const travel = move === 'flotte' ? 120 : move === 'monte' ? 11 : 17
      const run = (one.y + (now * one.speed) / travel) % 1
      const y = move === 'monte' ? run - 0.5 : 0.5 - run
      // Une braise s'éteint en montant, une étoile scintille.
      const life =
        move === 'monte' ? 1 - run * 0.75 : move === 'flotte' ? 0.7 + 0.3 * sway * sway : 1
      matrix.makeScale(one.size * life, one.size * life, 1)
      matrix.setPosition((one.x - 0.5) * AIR.width + sway * 0.28, y * AIR.height, AIR.z)
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, texture, update }
}

interface Machine {
  group: THREE.Group
  textures: THREE.Texture[]
  update: (now: number, dim: number) => void
}

/** Les rouages et la trotteuse, derrière la cible : ils tournent pour de vrai. */
function movement(): Machine {
  const group = new THREE.Group()
  const gear = (teeth: number, radius: number, spokes: number) => {
    const outline = new THREE.Shape()
    const steps = teeth * 4
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const r = radius * (i % 4 < 2 ? 1 : 0.9)
      if (i === 0) outline.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else outline.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    for (let i = 0; i < spokes; i++) {
      const [a0, a1] = [(i + 0.12) / spokes, (i + 0.88) / spokes].map((t) => t * Math.PI * 2)
      const hole = new THREE.Path()
      hole.absarc(0, 0, radius * 0.74, a0, a1, false)
      hole.absarc(0, 0, radius * 0.26, a1, a0, true)
      hole.closePath()
      outline.holes.push(hole)
    }
    return new THREE.ExtrudeGeometry(outline, {
      depth: 0.05,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 20,
    })
  }
  // Leurs dents s'engrènent : deux voisins tournent à l'envers l'un de l'autre.
  const wheels = [
    { x: -7.1, y: 2.4, teeth: 36, radius: 1.7, color: '#e0ac4e', turn: 0.16 },
    { x: -9.3, y: 0.9, teeth: 20, radius: 1, color: '#a9bbdf', turn: -0.288 },
    { x: 7, y: -2.3, teeth: 40, radius: 1.9, color: '#a9bbdf', turn: -0.13 },
    { x: 9.2, y: -0.5, teeth: 20, radius: 1, color: '#e0ac4e', turn: 0.26 },
    { x: 8.4, y: 3, teeth: 24, radius: 1.15, color: '#c48f3c', turn: 0.2 },
    { x: -8.4, y: -3.1, teeth: 28, radius: 1.35, color: '#8fa4cf', turn: -0.18 },
  ].map(({ x, y, teeth, radius, color, turn }) => {
    const material = new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: 0.34 })
    const mesh = new THREE.Mesh(gear(teeth, radius, 5), material)
    mesh.position.set(x, y, -1.62)
    group.add(mesh)
    return { mesh, turn }
  })
  const hand = new THREE.PlaneGeometry(0.05, 4.9)
  hand.translate(0, 2.2, 0)
  const steel = new THREE.MeshBasicMaterial({ color: '#ff5a5a' })
  const seconds = new THREE.Mesh(hand, steel)
  seconds.position.z = -1.58
  group.add(seconds)
  const red = steel.color.clone()
  return {
    group,
    textures: [],
    update: (now: number, dim: number) => {
      for (const { mesh, turn } of wheels) mesh.rotation.z = now * turn
      // La trotteuse bat la seconde, avec son petit rebond.
      const beat = Math.floor(now)
      const since = now - beat
      const settle = 1 - Math.exp(-since * 26) * Math.cos(since * 60)
      seconds.rotation.z = -((beat - 1 + settle) / 60) * Math.PI * 2
      steel.color.copy(red).multiplyScalar(dim)
    },
  }
}

/** Les bougies de la Grande Salle : elles flottent, chacune à son rythme. */
function candles(): Machine {
  const texture = image(64, 192, (ctx) => {
    const light = ctx.createRadialGradient(32, 46, 0, 32, 46, 32)
    light.addColorStop(0, 'rgba(255, 214, 120, 0.9)')
    light.addColorStop(0.4, 'rgba(255, 170, 60, 0.3)')
    light.addColorStop(1, 'rgba(255, 150, 40, 0)')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 64, 96)
    const wax = ctx.createLinearGradient(22, 0, 42, 0)
    wax.addColorStop(0, '#c9ae80')
    wax.addColorStop(0.4, '#fff4d8')
    wax.addColorStop(1, '#b8986a')
    ctx.fillStyle = wax
    ctx.beginPath()
    ctx.roundRect(23, 72, 18, 112, 5)
    ctx.fill()
    ctx.fillStyle = '#fff8dc'
    ctx.beginPath()
    ctx.moveTo(32, 18)
    ctx.bezierCurveTo(46, 44, 42, 68, 32, 70)
    ctx.bezierCurveTo(22, 68, 18, 44, 32, 18)
    ctx.fill()
  })
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  })
  const count = 34
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.9), material, count)
  mesh.frustumCulled = false
  const flock = Array.from({ length: count }, (_, i) => {
    const size = 0.55 + Math.random() * 0.55
    return {
      // Une de chaque côté tour à tour : le haut de la cible reste dégagé.
      x: (i % 2 ? 1 : -1) * (2.6 + (i / count) * 7.2 + Math.random() * 0.5),
      y: 1.5 + Math.random() * 2.6,
      size,
      phase: Math.random() * Math.PI * 2,
    }
  })
  const matrix = new THREE.Matrix4()
  const group = new THREE.Group()
  group.add(mesh)
  return {
    group,
    textures: [texture],
    update: (now: number, dim: number) => {
      flock.forEach(({ x, y, size, phase }, i) => {
        matrix.makeScale(size, size, 1)
        matrix.setPosition(x, y + Math.sin(now * 0.7 + phase) * 0.09, -1.5)
        mesh.setMatrixAt(i, matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
      material.color.setScalar(dim)
    },
  }
}

/** Ce qui bouge pour de vrai dans une salle. */
const MACHINES: Partial<Record<BoardId, () => Machine>> = {
  horlogerie: movement,
  poudlard: candles,
}

export function buildRoom(id: BoardId): Room {
  const look = LOOKS[id]
  const group = new THREE.Group()
  const extras = new THREE.Group()
  const sheet = new THREE.PlaneGeometry(ROOM.width, ROOM.height)

  const wallImage = image(2048, 1024, (ctx) => paintRoom(ctx, id, 'wall', look.dusk))
  const wall = new THREE.MeshBasicMaterial({ map: wallImage })
  const back = new THREE.Mesh(sheet, wall)
  back.position.z = -1.7

  const glowImage = image(1024, 512, (ctx) => paintRoom(ctx, id, 'glow', look.dusk))
  const glow = new THREE.MeshBasicMaterial({
    map: glowImage,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const front = new THREE.Mesh(sheet, glow)
  front.position.z = -1.66
  group.add(back, front, extras)

  const textures: THREE.Texture[] = [wallImage, glowImage]
  const motes = look.motes.count > 0 ? buildMotes(look.motes, id === 'arcade') : null
  if (motes) {
    extras.add(motes.mesh)
    textures.push(motes.texture)
  }
  const machine = MACHINES[id]?.()
  if (machine) {
    group.add(machine.group)
    textures.push(...machine.textures)
  }

  return {
    ...look,
    group,
    extras,
    textures,
    update: (now, heat, dim) => {
      const flame = Math.sin(now * 7.3) * 0.5 + Math.sin(now * 11.9 + 1.3) * 0.3
      const breath = Math.sin(now * 0.9) * 0.12 * (1 - look.flicker)
      glow.color.setScalar(dim * (0.72 + breath + flame * 0.16 * look.flicker + heat * 0.75))
      wall.color.setScalar(dim * (0.86 + heat * 0.18))
      machine?.update(now, dim)
      if (extras.visible) motes?.update(now)
    },
  }
}
