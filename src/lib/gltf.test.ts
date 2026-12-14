import { describe, expect, it } from 'vitest';
import { parseGltf } from './gltf';

function pad(bytes: Uint8Array, filler: number): Uint8Array {
  const remainder = bytes.length % 4;
  if (remainder === 0) return bytes;
  const padded = new Uint8Array(bytes.length + (4 - remainder));
  padded.set(bytes);
  padded.fill(filler, bytes.length);
  return padded;
}

function buildGlb(json: object, binary: ArrayBuffer): ArrayBuffer {
  const jsonChunk = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const binChunk = pad(new Uint8Array(binary), 0);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);

  view.setUint32(12, jsonChunk.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(jsonChunk, 20);

  const binStart = 20 + jsonChunk.length;
  view.setUint32(binStart, binChunk.length, true);
  view.setUint32(binStart + 4, 0x004e4942, true);
  bytes.set(binChunk, binStart + 8);

  return buffer;
}

const TRIANGLE = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);

const MESH = {
  buffers: [{ byteLength: TRIANGLE.byteLength }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: TRIANGLE.byteLength }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  nodes: [{ mesh: 0 }],
  scenes: [{ nodes: [0] }],
  scene: 0,
};

describe('parseGltf', () => {
  it('reads a GLB triangle', () => {
    const model = parseGltf(buildGlb(MESH, TRIANGLE.buffer));

    expect(model.triangles).toHaveLength(1);
    expect(model.triangles[0].a).toEqual({ x: 0, y: 0, z: 0 });
    expect(model.triangles[0].b).toEqual({ x: 1, y: 0, z: 0 });
  });

  it('applies node translations', () => {
    const json = { ...MESH, nodes: [{ mesh: 0, translation: [10, 20, 30] }] };
    const model = parseGltf(buildGlb(json, TRIANGLE.buffer));

    expect(model.triangles[0].a).toEqual({ x: 10, y: 20, z: 30 });
  });

  it('reads a .gltf with a base64 buffer', () => {
    const base64 = btoa(String.fromCharCode(...new Uint8Array(TRIANGLE.buffer)));
    const json = {
      ...MESH,
      buffers: [{ uri: `data:application/octet-stream;base64,${base64}`, byteLength: TRIANGLE.byteLength }],
    };
    const model = parseGltf(new TextEncoder().encode(JSON.stringify(json)).buffer as ArrayBuffer);

    expect(model.triangles).toHaveLength(1);
  });

  it('refuses external buffers', () => {
    const json = { ...MESH, buffers: [{ uri: 'triangle.bin', byteLength: TRIANGLE.byteLength }] };

    expect(() => parseGltf(new TextEncoder().encode(JSON.stringify(json)).buffer as ArrayBuffer)).toThrow(
      /Externe buffers/,
    );
  });

  it('rejects a file without geometry', () => {
    expect(() => parseGltf(new TextEncoder().encode('{"scenes":[]}').buffer as ArrayBuffer)).toThrow(/geen driehoeken/);
  });
});
