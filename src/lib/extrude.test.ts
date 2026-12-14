import { describe, expect, it } from 'vitest';
import { extrude, signedArea, toPolygons, type Point } from './extrude';

function square(size = 10): Point[] {
  return [
    [0, 0],
    [size, 0],
    [size, size],
    [0, size],
  ];
}

describe('signedArea', () => {
  it('is positive for counter-clockwise rings', () => {
    expect(signedArea(square())).toBeCloseTo(100);
  });

  it('is negative for clockwise rings', () => {
    expect(signedArea([...square()].reverse())).toBeCloseTo(-100);
  });
});

describe('toPolygons', () => {
  it('treats a nested ring as a hole', () => {
    const polygons = toPolygons([square(10), square(4).map(([x, y]) => [x + 3, y + 3] as Point)]);

    expect(polygons).toHaveLength(1);
    expect(polygons[0].holes).toHaveLength(1);
    expect(polygons[0].outer).toHaveLength(4);
  });

  it('keeps two separate rings as two polygons', () => {
    const second = square(4).map(([x, y]) => [x + 20, y] as Point);
    const polygons = toPolygons([square(10), second]);

    expect(polygons).toHaveLength(2);
    expect(polygons.every((polygon) => polygon.holes.length === 0)).toBe(true);
  });

  it('drops degenerate rings', () => {
    expect(toPolygons([[[0, 0], [1, 1], [2, 2]]])).toHaveLength(0);
  });
});

describe('extrude', () => {
  it('produces caps and walls between the given z planes', () => {
    const triangles = extrude({ outer: square(10), holes: [] }, { depth: 5, z: 2, color: [1, 2, 3] });

    expect(triangles).toHaveLength(4 * 2 + 2 * 2);

    const zs = triangles.flatMap((triangle) => [triangle.a.z, triangle.b.z, triangle.c.z]);
    expect(Math.min(...zs)).toBeCloseTo(2);
    expect(Math.max(...zs)).toBeCloseTo(7);
  });

  it('caps a polygon with a hole without filling the hole', () => {
    const solid = extrude({ outer: square(10), holes: [] }, { depth: 1, color: [255, 255, 255] });
    const holed = extrude(
      { outer: square(10), holes: [square(4).map(([x, y]) => [x + 3, y + 3] as Point)] },
      { depth: 1, color: [255, 255, 255] },
    );

    expect(holed.length).toBeGreaterThan(solid.length);
    // The hole adds no cap area: all cap centroids stay outside the inner square.
    const caps = holed.filter((triangle) => triangle.a.z === triangle.b.z && triangle.b.z === triangle.c.z);
    for (const cap of caps) {
      const x = (cap.a.x + cap.b.x + cap.c.x) / 3;
      const y = (cap.a.y + cap.b.y + cap.c.y) / 3;
      const insideHole = x > 3 && x < 7 && y > 3 && y < 7;
      expect(insideHole).toBe(false);
    }
  });
});
