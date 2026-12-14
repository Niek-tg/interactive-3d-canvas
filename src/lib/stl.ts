import type { Model, Rgb, Triangle, Vec3 } from './geometry';

const STL_COLOUR: Rgb = [140, 153, 168];

function isBinary(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const triangles = new DataView(buffer).getUint32(80, true);
  return 84 + triangles * 50 === buffer.byteLength;
}

function parseBinary(buffer: ArrayBuffer): Triangle[] {
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  const triangles: Triangle[] = [];

  for (let index = 0; index < count; index++) {
    const offset = 84 + index * 50;
    const vertex = (n: number): Vec3 => ({
      x: view.getFloat32(offset + n * 12, true),
      y: view.getFloat32(offset + n * 12 + 4, true),
      z: view.getFloat32(offset + n * 12 + 8, true),
    });
    triangles.push({ a: vertex(0), b: vertex(1), c: vertex(2), color: STL_COLOUR });
  }
  return triangles;
}

function parseAscii(buffer: ArrayBuffer): Triangle[] {
  const text = new TextDecoder().decode(buffer);
  const vertices = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)].map((match) => ({
    x: Number(match[1]),
    y: Number(match[2]),
    z: Number(match[3]),
  }));

  const triangles: Triangle[] = [];
  for (let index = 0; index + 2 < vertices.length; index += 3) {
    triangles.push({ a: vertices[index], b: vertices[index + 1], c: vertices[index + 2], color: STL_COLOUR });
  }
  return triangles;
}

export function parseStl(buffer: ArrayBuffer): Model {
  const triangles = isBinary(buffer) ? parseBinary(buffer) : parseAscii(buffer);
  if (triangles.length === 0 || triangles.some((t) => !Number.isFinite(t.a.x))) {
    throw new Error('Dit STL-bestand bevat geen leesbare driehoeken.');
  }
  return { triangles };
}
