import type { Model, Rgb, Triangle, Vec3 } from './geometry';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const MODE_TRIANGLES = 4;
const DEFAULT_COLOUR: Rgb = [150, 160, 170];

type Mat4 = number[];

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

interface GltfJson {
  buffers?: { uri?: string; byteLength: number }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  accessors?: {
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  materials?: { pbrMetallicRoughness?: { baseColorFactor?: number[] } }[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[];
  nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
  scenes?: { nodes?: number[] }[];
  scene?: number;
}

function readContainer(buffer: ArrayBuffer): { json: GltfJson; bin?: ArrayBuffer } {
  const view = new DataView(buffer);
  if (buffer.byteLength < 12 || view.getUint32(0, true) !== GLB_MAGIC) {
    try {
      return { json: JSON.parse(new TextDecoder().decode(buffer)) as GltfJson };
    } catch {
      throw new Error('Dit glTF-bestand kon niet worden gelezen.');
    }
  }

  let offset = 12;
  let json: GltfJson | undefined;
  let bin: ArrayBuffer | undefined;

  while (offset + 8 <= buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + length > buffer.byteLength) break;
    const chunk = buffer.slice(start, start + length);
    if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(chunk)) as GltfJson;
    else if (type === CHUNK_BIN) bin = chunk;
    offset = start + length;
  }

  if (!json) throw new Error('Dit GLB-bestand bevat geen scènebeschrijving.');
  return { json, bin };
}

function bufferBytes(json: GltfJson, bin: ArrayBuffer | undefined, index: number): ArrayBuffer {
  const buffer = json.buffers?.[index];
  if (!buffer) throw new Error('Dit glTF-bestand verwijst naar een ontbrekende buffer.');

  if (!buffer.uri) {
    if (!bin) throw new Error('Dit glTF-bestand mist binaire data.');
    return bin;
  }

  const match = /^data:[^,]*;base64,(.*)$/s.exec(buffer.uri);
  if (!match) {
    throw new Error('Externe buffers worden niet ondersteund. Gebruik een .glb of een .gltf met ingebedde data.');
  }

  const decoded = atob(match[1]);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
  return bytes.buffer;
}

function readFloats(json: GltfJson, bin: ArrayBuffer | undefined, accessorIndex: number, size: number): Float32Array {
  const accessor = json.accessors?.[accessorIndex];
  const view = accessor?.bufferView === undefined ? undefined : json.bufferViews?.[accessor.bufferView];
  if (!accessor || !view) throw new Error('Dit glTF-bestand bevat ongeldige attribuutdata.');
  if (accessor.componentType !== 5126) throw new Error('Alleen float-attributen worden ondersteund.');

  const bytes = bufferBytes(json, bin, view.buffer);
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? size * 4;
  const out = new Float32Array(accessor.count * size);
  const data = new DataView(bytes);

  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < size; c++) out[i * size + c] = data.getFloat32(offset + i * stride + c * 4, true);
  }
  return out;
}

function readIndices(json: GltfJson, bin: ArrayBuffer | undefined, accessorIndex: number): Uint32Array {
  const accessor = json.accessors?.[accessorIndex];
  const view = accessor?.bufferView === undefined ? undefined : json.bufferViews?.[accessor.bufferView];
  if (!accessor || !view) throw new Error('Dit glTF-bestand bevat ongeldige indexdata.');

  const bytes = bufferBytes(json, bin, view.buffer);
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = new DataView(bytes);
  const out = new Uint32Array(accessor.count);

  for (let i = 0; i < accessor.count; i++) {
    if (accessor.componentType === 5121) out[i] = data.getUint8(offset + i);
    else if (accessor.componentType === 5123) out[i] = data.getUint16(offset + i * 2, true);
    else out[i] = data.getUint32(offset + i * 4, true);
  }
  return out;
}

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

function nodeMatrix(node: NonNullable<GltfJson['nodes']>[number]): Mat4 {
  if (node.matrix) return node.matrix;

  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function transformPoint(m: Mat4, x: number, y: number, z: number): Vec3 {
  return {
    x: m[0] * x + m[4] * y + m[8] * z + m[12],
    y: m[1] * x + m[5] * y + m[9] * z + m[13],
    z: m[2] * x + m[6] * y + m[10] * z + m[14],
  };
}

function materialColour(json: GltfJson, materialIndex?: number): Rgb {
  const factor = materialIndex === undefined ? undefined : json.materials?.[materialIndex]?.pbrMetallicRoughness?.baseColorFactor;
  if (!factor) return DEFAULT_COLOUR;
  return [factor[0] * 255, factor[1] * 255, factor[2] * 255];
}

function addMesh(
  json: GltfJson,
  bin: ArrayBuffer | undefined,
  meshIndex: number,
  matrix: Mat4,
  triangles: Triangle[],
): void {
  for (const primitive of json.meshes?.[meshIndex]?.primitives ?? []) {
    if ((primitive.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) continue;
    const positionAccessor = primitive.attributes.POSITION;
    if (positionAccessor === undefined) continue;

    const positions = readFloats(json, bin, positionAccessor, 3);
    const indices = primitive.indices === undefined
      ? Uint32Array.from({ length: positions.length / 3 }, (_, i) => i)
      : readIndices(json, bin, primitive.indices);
    const colour = materialColour(json, primitive.material);

    for (let i = 0; i + 2 < indices.length; i += 3) {
      const vertex = (index: number): Vec3 =>
        transformPoint(matrix, positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
      triangles.push({ a: vertex(indices[i]), b: vertex(indices[i + 1]), c: vertex(indices[i + 2]), color: colour });
    }
  }
}

export function parseGltf(buffer: ArrayBuffer): Model {
  const { json, bin } = readContainer(buffer);
  const triangles: Triangle[] = [];
  const nodes = json.nodes ?? [];
  const scene = json.scenes?.[json.scene ?? 0];

  const visit = (index: number, parent: Mat4): void => {
    const node = nodes[index];
    if (!node) return;
    const matrix = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) addMesh(json, bin, node.mesh, matrix, triangles);
    for (const child of node.children ?? []) visit(child, matrix);
  };

  const roots = scene?.nodes ?? nodes.map((_, index) => index);
  for (const root of roots) visit(root, IDENTITY);

  if (triangles.length === 0) throw new Error('Dit glTF-bestand bevat geen driehoeken.');
  return { triangles };
}
