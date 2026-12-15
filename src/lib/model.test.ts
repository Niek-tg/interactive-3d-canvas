import { describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, MeshPhysicalMaterial, TorusGeometry, Vector3 } from 'three';
import {
  neutralMaterial,
  countTriangles,
  createGltfModel,
  createStlModel,
  normalise,
  assertEmbeddedGltfResources,
} from './model';

const ASCII_STL = `solid tetra
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 1 0 0
      vertex 0 1 0
    endloop
  endfacet
  facet normal 0 1 0
    outer loop
      vertex 0 0 0
      vertex 0 1 0
      vertex 0 0 1
    endloop
  endfacet
endsolid tetra
`;

function ascii(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function binary(vertices: [number, number, number][]): ArrayBuffer {
  const triangleCount = vertices.length / 3;
  const buffer = new ArrayBuffer(84 + triangleCount * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangleCount, true);

  vertices.forEach((vertex, index) => {
    const offset = 84 + Math.floor(index / 3) * 50 + (index % 3) * 12;
    view.setFloat32(offset, vertex[0], true);
    view.setFloat32(offset + 4, vertex[1], true);
    view.setFloat32(offset + 8, vertex[2], true);
  });

  return buffer;
}

describe('createStlModel', () => {
  it('reads an ASCII STL', async () => {
    const mesh = await createStlModel(ascii(ASCII_STL));

    expect(mesh.geometry.attributes.position.count).toBe(6);
    expect((mesh.material as MeshPhysicalMaterial).metalness).toBeGreaterThan(0);
  });

  it('reads a binary STL', async () => {
    const mesh = await createStlModel(
      binary([
        [0, 0, 0],
        [2, 0, 0],
        [0, 2, 0],
      ]),
    );

    expect(mesh.geometry.attributes.position.count).toBe(3);
  });

  it('rejects garbage with a Dutch message', async () => {
    await expect(createStlModel(ascii('dit is geen stl'))).rejects.toThrow(/geen leesbare driehoeken/);
  });
});

describe('createGltfModel', () => {
  const remoteGltf = JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ byteLength: 36, uri: 'https://example.com/model.bin' }],
  });

  it('rejects external buffers without issuing a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(createGltfModel(ascii(remoteGltf))).rejects.toThrow(/verwijst naar het externe bestand/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('rejects relative image references', async () => {
    const gltf = JSON.stringify({
      asset: { version: '2.0' },
      images: [{ uri: 'textures/albedo.png' }],
    });

    await expect(createGltfModel(ascii(gltf))).rejects.toThrow(/textures\/albedo\.png/);
  });

  it('rejects external resources inside a GLB JSON chunk', async () => {
    const json = new TextEncoder().encode(JSON.stringify({ buffers: [{ uri: 'model.bin' }] }));
    const padded = json.length % 4 === 0 ? json : new Uint8Array([...json, ...[32, 32, 32].slice(0, 4 - (json.length % 4))]);
    const buffer = new ArrayBuffer(12 + 8 + padded.length);
    const view = new DataView(buffer);
    view.setUint32(0, 0x46546c67, true); // glTF
    view.setUint32(4, 2, true);
    view.setUint32(8, buffer.byteLength, true);
    view.setUint32(12, padded.length, true);
    view.setUint32(16, 0x4e4f534a, true); // JSON
    new Uint8Array(buffer, 20).set(padded);

    await expect(createGltfModel(buffer)).rejects.toThrow(/model\.bin/);
  });

  it('allows embedded data URIs', () => {
    expect(() =>
      assertEmbeddedGltfResources({
        buffers: [{ uri: 'data:application/octet-stream;base64,AAAA' }],
        images: [{ uri: 'data:image/png;base64,AAAA' }],
      }),
    ).not.toThrow();
  });

  it('rejects unreadable JSON with a Dutch message', async () => {
    await expect(createGltfModel(ascii('dit is geen gltf'))).rejects.toThrow(/geen leesbare JSON/);
  });
});

describe('normalise', () => {
  it('scales to a unit model floating just above the floor', () => {
    const torus = new Mesh(new TorusGeometry(0.38, 0.14, 16, 32), neutralMaterial());
    torus.position.set(4, -2, 1);

    const wrapper = normalise(torus);
    const box = new Box3().setFromObject(wrapper);
    const size = box.getSize(new Vector3());

    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(1, 5);
    expect(box.min.y).toBeCloseTo(0.06, 5);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 5);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(0, 5);
  });

  it('refuses an empty model', () => {
    expect(() => normalise(new Mesh())).toThrow(/geen zichtbare geometrie/);
  });
});

describe('countTriangles', () => {
  it('counts indexed and non-indexed geometry', () => {
    expect(countTriangles(new Mesh(new TorusGeometry(0.38, 0.14, 8, 8)))).toBeGreaterThan(100);
  });
});
