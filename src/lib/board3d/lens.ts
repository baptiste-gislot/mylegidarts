import * as THREE from 'three'

/** Diamètre de la loupe à l'écran, en pixels CSS. */
export const LENS_SIZE = 230
const LENS_ZOOM = 2.8
/** Calque des repères que seule la loupe voit. */
export const LENS_LAYER = 2

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 rim;
  uniform float size;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * size;
    float d = length(p);
    float radius = size * 0.5 - 1.0;
    vec3 color = texture2D(map, vUv).rgb;
    // Le verre s'assombrit au bord, puis l'anneau jaune.
    color *= 1.0 - 0.35 * smoothstep(radius * 0.72, radius, d);
    color = mix(color, rim, smoothstep(radius - 4.0, radius - 3.0, d));
    // Le point visé : un réticule ouvert au centre, pour voir où se plantera la pointe.
    float arm = min(abs(p.x), abs(p.y));
    float along = max(abs(p.x), abs(p.y));
    float cross = (1.0 - smoothstep(0.7, 1.5, arm)) * step(5.0, along) * step(along, 17.0);
    color = mix(color, rim, cross);
    gl_FragColor = vec4(color, 1.0 - smoothstep(radius - 0.8, radius + 0.2, d));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export interface Lens {
  /** Filme la zone sous le curseur ; à appeler avant le rendu principal. */
  capture: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    cursor: { x: number; y: number },
    view: { width: number; height: number },
  ) => void
  /** Pose la loupe par-dessus l'image. */
  draw: (renderer: THREE.WebGLRenderer) => void
  setPixelRatio: (ratio: number) => void
  dispose: () => void
}

export function createLens(): Lens {
  const target = new THREE.WebGLRenderTarget(LENS_SIZE, LENS_SIZE, {
    samples: 4,
    type: THREE.HalfFloatType,
  })
  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: target.texture },
      rim: { value: new THREE.Color('#ffd23f') },
      size: { value: LENS_SIZE },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
  })
  const geometry = new THREE.PlaneGeometry(LENS_SIZE, LENS_SIZE)
  const glass = new THREE.Mesh(geometry, material)
  const overlay = new THREE.Scene()
  overlay.add(glass)
  const flat = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1)
  const eye = new THREE.PerspectiveCamera()

  return {
    capture: (renderer, scene, camera, cursor, view) => {
      const span = LENS_SIZE / LENS_ZOOM
      // Le cadrage principal peut être décalé : la loupe part du même décalage.
      const shift = { x: camera.view?.offsetX ?? 0, y: camera.view?.offsetY ?? 0 }
      eye.copy(camera, false)
      // Sans les fléchettes plantées, qui cacheraient ce qu'on vise : une pastille
      // marque leur impact.
      eye.layers.set(0)
      eye.layers.enable(LENS_LAYER)
      eye.setViewOffset(
        view.width,
        view.height,
        shift.x + cursor.x - span / 2,
        shift.y + cursor.y - span / 2,
        span,
        span,
      )
      flat.right = view.width
      flat.top = view.height
      flat.updateProjectionMatrix()
      glass.position.set(cursor.x, view.height - cursor.y, 0)
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
    },
    draw: (renderer) => renderer.render(overlay, flat),
    setPixelRatio: (ratio) => target.setSize(LENS_SIZE * ratio, LENS_SIZE * ratio),
    dispose: () => {
      target.dispose()
      material.dispose()
      geometry.dispose()
    },
  }
}
