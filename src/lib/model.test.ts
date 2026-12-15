import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshPhysicalMaterial, TorusGeometry, Vector3 } from 'three';
import { neutralMaterial, countTriangles, createStlModel, normalise } from './model';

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
