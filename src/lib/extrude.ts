import earcut from 'earcut';
import type { Rgb, Triangle, Vec3 } from './geometry';

export type Point = [x: number, y: number];

export interface Polygon {
  outer: Point[];
  holes: Point[][];
}

export interface ExtrudeOptions {
  /** Extrusion length along +z. */
  depth: number;
  /** z of the back face; the front face sits at z + depth. */
  z?: number;
  color: Rgb;
  /** Paint order band for stacked layers. */
  layer?: number;
}

/** Twice the signed area; positive means counter-clockwise in a y-up frame. */
export function signedArea(ring: Point[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return sum / 2;
}

function counterClockwise(ring: Point[]): Point[] {
  return signedArea(ring) < 0 ? [...ring].reverse() : ring;
}

function pointInRing([x, y]: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function ringInside(inner: Point[], outer: Point[]): boolean {
  let hits = 0;
  for (const point of inner) if (pointInRing(point, outer)) hits++;
  return hits > inner.length / 2;
}

/**
 * Sort flattened subpaths into outer rings with their holes. Holes are the
 * rings nested an odd number of levels deep, which covers the even-odd and
 * nonzero fills of traced wordmarks.
 */
export function toPolygons(rings: Point[][]): Polygon[] {
  const usable = rings.filter((ring) => ring.length >= 3 && Math.abs(signedArea(ring)) > 1e-6);
  const depth = usable.map((ring) => usable.filter((other) => other !== ring && ringInside(ring, other)).length);

  const polygons: Polygon[] = [];
  usable.forEach((ring, index) => {
    if (depth[index] % 2 !== 0) return;
    const holes = usable.filter(
      (other, otherIndex) => depth[otherIndex] === depth[index] + 1 && ringInside(other, ring),
    );
    polygons.push({ outer: counterClockwise(ring), holes: holes.map(counterClockwise) });
  });
  return polygons;
}

/** Extrude a polygon with holes into closed triangles (caps plus side walls). */
export function extrude(polygon: Polygon, options: ExtrudeOptions): Triangle[] {
  const z = options.z ?? 0;
  const front = z + options.depth;
  const rings = [polygon.outer, ...polygon.holes].map(counterClockwise);

  const flat: number[] = [];
  const holeIndices: number[] = [];
  for (const ring of rings) {
    if (ring !== rings[0]) holeIndices.push(flat.length / 2);
    for (const [x, y] of ring) flat.push(x, y);
  }

  const indices = earcut(flat, holeIndices);
  const triangles: Triangle[] = [];

  for (let i = 0; i < indices.length; i += 3) {
    const points: [number, number][] = [indices[i], indices[i + 1], indices[i + 2]].map((index) => [
      flat[index * 2],
      flat[index * 2 + 1],
    ]);
    // earcut may return either winding; orient the caps explicitly.
    const ordered = signedArea(points) >= 0 ? points : [points[0], points[2], points[1]];
    const cap = (height: number): Vec3[] => ordered.map(([x, y]) => ({ x, y, z: height }));

    const [a, b, c] = cap(front);
    triangles.push({ a, b, c, color: options.color, layer: options.layer });

    const [d, e, f] = cap(z);
    triangles.push({ a: d, b: f, c: e, color: options.color, layer: options.layer });
  }

  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      const a: Vec3 = { x: ax, y: ay, z };
      const b: Vec3 = { x: bx, y: by, z };
      const c: Vec3 = { x: bx, y: by, z: front };
      const d: Vec3 = { x: ax, y: ay, z: front };
      triangles.push({ a, b, c, color: options.color, layer: options.layer });
      triangles.push({ a, b: c, c: d, color: options.color, layer: options.layer });
    }
  }

  return triangles;
}
