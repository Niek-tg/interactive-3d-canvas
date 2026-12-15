import { Box3, Group, Mesh, MeshPhysicalMaterial, Vector3, type Material, type Object3D, type Texture } from 'three';
import { buildSvgModel } from './logo';
import { FLOAT_HEIGHT } from './framing';

export const MAX_TRIANGLES = 300_000;
export const MAX_BYTES = 20 * 1024 * 1024;

/** Material for models without their own colours (STL, vertex-coloured glTF). */
export function neutralMaterial(): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({ color: 0x8b98a1, roughness: 0.35, metalness: 0.15, envMapIntensity: 0.55 });
}

export function countTriangles(root: Object3D): number {
  let total = 0;
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const geometry = child.geometry;
    total += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  });
  return Math.round(total);
}

export function disposeObject(root: Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    const materials: Material[] = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && (value as Texture).isTexture) (value as Texture).dispose();
      }
      material.dispose();
    }
  });
}

/**
 * Scale the model so its largest dimension is 1, centre it on x/z and let it
 * float FLOAT_HEIGHT above the floor. Returns the wrapper the viewer rotates.
 */
export function normalise(object: Object3D): Group {
  const wrapper = new Group();
  wrapper.add(object);
  object.updateMatrixWorld(true);

  const box = new Box3().setFromObject(object);
  const size = box.getSize(new Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(largest) || largest <= 0) {
    throw new Error('Het model bevat geen zichtbare geometrie.');
  }

  const scale = 1 / largest;
  object.scale.multiplyScalar(scale);
  object.updateMatrixWorld(true);

  const scaled = new Box3().setFromObject(object);
  const centre = scaled.getCenter(new Vector3());

  // Offsets are parent-space deltas, so they hold for nested glTF hierarchies.
  object.position.x -= centre.x;
  object.position.z -= centre.z;
  object.position.y += FLOAT_HEIGHT - scaled.min.y;
  object.updateMatrixWorld(true);

  return wrapper;
}

export function ensureBudget(root: Object3D): void {
  if (countTriangles(root) > MAX_TRIANGLES) {
    throw new Error('Dit model is te groot om te tonen (meer dan 300.000 driehoeken).');
  }
}

export async function createStlModel(buffer: ArrayBuffer): Promise<Mesh> {
  const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
  let geometry;
  try {
    geometry = new STLLoader().parse(buffer);
  } catch {
    throw new Error('Dit STL-bestand bevat geen leesbare driehoeken.');
  }
  if (geometry.attributes.position.count === 0) throw new Error('Dit STL-bestand bevat geen leesbare driehoeken.');
  return new Mesh(geometry, neutralMaterial());
}

interface GltfJson {
  buffers?: { uri?: string }[];
  images?: { uri?: string }[];
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_JSON_CHUNK = 0x4e4f534a; // 'JSON'

/** Read the glTF JSON from either a plain .gltf document or a .glb JSON chunk. */
function gltfJson(buffer: ArrayBuffer): GltfJson {
  const view = new DataView(buffer);
  if (buffer.byteLength >= 12 && view.getUint32(0, true) === GLB_MAGIC) {
    let offset = 12;
    while (offset + 8 <= buffer.byteLength) {
      const length = view.getUint32(offset, true);
      const type = view.getUint32(offset + 4, true);
      const start = offset + 8;
      if (start + length > buffer.byteLength) break;
      if (type === GLB_JSON_CHUNK) {
        return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, start, length)));
      }
      offset = start + length;
    }
    throw new Error('Geen JSON-blok in dit GLB-bestand.');
  }
  return JSON.parse(new TextDecoder().decode(buffer));
}

/**
 * Reject external buffer/image references before three.js touches them: only
 * embedded `data:` URIs are allowed, so a local file can never trigger a
 * network request. Exported for the regression test.
 */
export function assertEmbeddedGltfResources(json: GltfJson): void {
  for (const resource of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    const uri = resource?.uri;
    if (uri === undefined || uri.startsWith('data:')) continue;
    throw new Error(
      `Dit glTF-bestand verwijst naar het externe bestand “${uri}”. Gebruik een .glb of een .gltf met ingebedde data.`,
    );
  }
}

export async function createGltfModel(buffer: ArrayBuffer): Promise<Object3D> {
  let json: GltfJson;
  try {
    json = gltfJson(buffer);
  } catch {
    throw new Error('Dit glTF-bestand bevat geen leesbare JSON.');
  }
  assertEmbeddedGltfResources(json);

  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  try {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    gltf.scene.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.castShadow = true;
      const materials: Material[] = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        const lit = material as MeshPhysicalMaterial;
        if (typeof lit.envMapIntensity === 'number') lit.envMapIntensity = Math.min(lit.envMapIntensity, 0.55);
      }
    });
    return gltf.scene;
  } catch {
    throw new Error('Dit glTF-bestand kon niet worden geladen. Gebruik een .glb of een .gltf met ingebedde data.');
  }
}

/** Build the object for an uploaded file; throws a Dutch message when it is unusable. */
export async function createModelFromFile(file: File): Promise<Object3D> {
  if (file.size > MAX_BYTES) throw new Error('Dit bestand is groter dan 20 MB.');

  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (name.endsWith('.svg')) {
    const svgText = new TextDecoder().decode(buffer);
    let model;
    try {
      model = buildSvgModel(svgText);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Dit SVG-bestand')) throw error;
      throw new Error('Dit SVG-bestand kon niet worden gelezen.');
    }
    ensureBudget(model);
    return model;
  }

  if (name.endsWith('.stl')) {
    const model = await createStlModel(buffer);
    ensureBudget(model);
    return model;
  }

  if (name.endsWith('.gltf') || name.endsWith('.glb')) {
    const model = await createGltfModel(buffer);
    ensureBudget(model);
    return model;
  }

  throw new Error('Kies een SVG-, STL-, glTF- of GLB-bestand.');
}
