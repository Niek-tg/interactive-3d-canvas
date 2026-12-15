import { DirectionalLight, HemisphereLight, PMREMGenerator, type Mesh, type Scene, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface LightRig {
  setCompact(compact: boolean): void;
}

/**
 * Four-light rig plus a procedural environment (§4 of DESIGN-v2). The env is
 * three's own RoomEnvironment, so no HDRI file and no extra dependency.
 */
export function createLighting(renderer: WebGLRenderer, scene: Scene, compact: boolean): LightRig {
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.035);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.5;
  scene.add(new HemisphereLight(0xffffff, 0xd6e2e9, 0.38));

  const key = new DirectionalLight(0xfffdf8, 2.0);
  key.position.set(0.85, 3.2, 1.35);
  key.castShadow = true;
  const shadow = key.shadow;
  shadow.camera.left = -1.15;
  shadow.camera.right = 1.15;
  shadow.camera.top = 1.15;
  shadow.camera.bottom = -1.15;
  shadow.camera.near = 0.4;
  shadow.camera.far = 8;
  shadow.bias = -0.0006;
  shadow.normalBias = 0.018;
  scene.add(key);

  const fill = new DirectionalLight(0xdbe9f2, 0.38);
  fill.position.set(-2.4, 0.9, 1.7);
  scene.add(fill);

  const rim = new DirectionalLight(0xeaf4ff, 1.65);
  rim.position.set(-1.25, 1.7, -1.9);
  scene.add(rim);

  // The helper scene and the generator are not needed after the lookup texture exists.
  room.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) material.dispose();
  });
  pmrem.dispose();

  const setCompact = (small: boolean): void => {
    const size = small ? 1024 : 2048;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  };
  setCompact(compact);

  return { setCompact };
}
