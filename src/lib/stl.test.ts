import { describe, expect, it } from 'vitest';
import { parseStl } from './stl';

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

describe('parseStl', () => {
  it('reads an ASCII STL', () => {
    const model = parseStl(ascii(ASCII_STL));

    expect(model.triangles).toHaveLength(2);
    expect(model.triangles[0].b).toEqual({ x: 1, y: 0, z: 0 });
  });

  it('reads a binary STL', () => {
    const model = parseStl(
      binary([
        [0, 0, 0],
        [2, 0, 0],
        [0, 2, 0],
      ]),
    );

    expect(model.triangles).toHaveLength(1);
    expect(model.triangles[0].c).toEqual({ x: 0, y: 2, z: 0 });
    expect(model.triangles[0].color).toEqual([140, 153, 168]);
  });

  it('rejects an empty file', () => {
    expect(() => parseStl(new ArrayBuffer(0))).toThrow(/geen leesbare driehoeken/);
  });

  it('rejects a file with broken vertices', () => {
    expect(() => parseStl(ascii('solid x\nvertex a b c\nendsolid x'))).toThrow(/geen leesbare driehoeken/);
  });
});
