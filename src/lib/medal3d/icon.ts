import * as THREE from 'three'
import { paint } from '@/lib/board3d/units'

/** Côté de l'image de l'icône. */
const SIZE = 512
const MARGIN = 12
/** Mailles du relief par côté. */
const CELLS = 128
/** À cette distance du bord, en mailles, l'icône a pris toute son épaisseur. */
const SHOULDER = 19
const HEIGHT = 0.16

export interface EmbossedIcon {
  geometry: THREE.BufferGeometry
  /** L'icône en couleurs. */
  color: THREE.CanvasTexture
  /** Sa découpe et ses détails, sans les couleurs : pour la frapper dans le fer. */
  plain: THREE.CanvasTexture
}

function pixels(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canevas indisponible')
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** L'émoji recadré au plus juste : chaque police le pose à sa façon. */
function drawIcon(icon: string, fontFamily: string): HTMLCanvasElement {
  const room = SIZE * 1.5
  const rough = paint(room, room, (ctx) => {
    ctx.font = `${SIZE * 0.8}px ${fontFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(icon, room / 2, room / 2)
  })
  const { data } = pixels(rough)
  let [left, right, up, down] = [room, 0, room, 0]
  for (let i = 0; i < room * room; i++) {
    if (data[i * 4 + 3] < 24) continue
    const x = i % room
    const y = Math.floor(i / room)
    left = Math.min(left, x)
    right = Math.max(right, x)
    up = Math.min(up, y)
    down = Math.max(down, y)
  }
  const [width, height] = [right - left + 1, down - up + 1]
  return paint(SIZE, SIZE, (ctx) => {
    if (width <= 0) return
    const scale = (SIZE - 2 * MARGIN) / Math.max(width, height)
    const [w, h] = [width * scale, height * scale]
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(rough, left, up, width, height, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
  })
}

/** L'épaisseur en chaque nœud de la maille : un galet, plat au milieu, rond aux bords. */
function heights(drawing: HTMLCanvasElement): Float32Array {
  const side = CELLS + 1
  const small = pixels(paint(side, side, (ctx) => ctx.drawImage(drawing, 0, 0, side, side))).data
  const far = new Float32Array(side * side)
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= side || y >= side ? -0.5 : far[y * side + x]
  // Un nœud à moitié couvert est à moitié dedans : le bord suit la courbe, pas la maille.
  for (let i = 0; i < far.length; i++) {
    const cover = small[i * 4 + 3] / 255
    far[i] = cover > 0.99 ? 1e3 : cover - 0.5
  }
  // Distance au bord, en deux passes.
  const sweep = (order: number[], step: 1 | -1) => {
    for (const y of order) {
      for (const x of order) {
        const near = Math.min(
          at(x - step, y) + 1,
          at(x, y - step) + 1,
          at(x - step, y - step) + Math.SQRT2,
          at(x + step, y - step) + Math.SQRT2,
        )
        far[y * side + x] = Math.min(far[y * side + x], near)
      }
    }
  }
  const forward = Array.from({ length: side }, (_, i) => i)
  sweep(forward, 1)
  sweep([...forward].reverse(), -1)
  let height = far.map(
    (d) => Math.sqrt(1 - (1 - THREE.MathUtils.clamp(d / SHOULDER, 0, 1)) ** 2) * HEIGHT,
  )
  // Un léger lissage efface les arêtes du calcul de distance.
  for (let pass = 0; pass < 2; pass++) {
    const from = height
    const read = (x: number, y: number) =>
      from[THREE.MathUtils.clamp(y, 0, CELLS) * side + THREE.MathUtils.clamp(x, 0, CELLS)]
    height = from.map((own, i) => {
      if (own === 0) return 0
      const x = i % side
      const y = Math.floor(i / side)
      return (own * 2 + read(x - 1, y) + read(x + 1, y) + read(x, y - 1) + read(x, y + 1)) / 6
    })
  }
  return height
}

function reliefGeometry(height: Float32Array): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, CELLS, CELLS)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++) position.setZ(i, height[i])
  // Les mailles vides autour de l'icône ne servent à rien.
  const index = geometry.getIndex()
  const kept: number[] = []
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      if (face.some((node) => height[node] > 0)) kept.push(...face)
    }
  }
  geometry.setIndex(kept)
  geometry.computeVertexNormals()
  return geometry
}

/** Un émoji gonflé comme un galet d'émail, de côté 1 et posé sur z = 0. */
export function embossIcon(icon: string, fontFamily: string): EmbossedIcon {
  const drawing = drawIcon(icon, fontFamily)
  const plain = paint(SIZE, SIZE, (ctx) => {
    ctx.filter = 'grayscale(1) brightness(1.5) contrast(0.7)'
    ctx.drawImage(drawing, 0, 0)
  })
  const texture = (canvas: HTMLCanvasElement) => {
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    return map
  }
  return {
    geometry: reliefGeometry(heights(drawing)),
    color: texture(drawing),
    plain: texture(plain),
  }
}
