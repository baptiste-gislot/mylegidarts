import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/** Les reflets d'une pièce éclairée, pour que les métaux aient quelque chose à refléter. */
export function roomEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  return environment
}

/** Libère les géométries, matières et textures encore dans la scène, puis le contexte. */
export function dismantle(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat() as THREE.MeshStandardMaterial[]) {
      material.map?.dispose()
      material.dispose()
    }
  })
  renderer.dispose()
  renderer.forceContextLoss()
}
