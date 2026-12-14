import { describe, expect, it } from 'vitest';
import { flattenPath, svgLayers } from './svg-path';

describe('flattenPath', () => {
  it('flattens straight segments into a closed ring', () => {
    const rings = flattenPath('M0 0 H10 V10 H0 Z');

    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(4);
    expect(rings[0][0]).toEqual([0, 0]);
  });

  it('samples arcs instead of dropping them', () => {
    const rings = flattenPath('M2 10 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 z');

    expect(rings).toHaveLength(1);
    expect(rings[0].length).toBeGreaterThan(20);
    const xs = rings[0].map(([x]) => x);
    expect(Math.min(...xs)).toBeCloseTo(2, 0);
    expect(Math.max(...xs)).toBeCloseTo(18, 0);
  });

  it('applies an element transform', () => {
    const [ring] = flattenPath('M0 0 H1 V1 H0 Z', 'translate(10 5)');

    expect(ring).toContainEqual([10, 5]);
  });

  it('returns no rings for an empty path', () => {
    expect(flattenPath('')).toEqual([]);
  });
});

describe('svgLayers', () => {
  it('reads path fill in document order', () => {
    const layers = svgLayers(
      '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#fff" d="M0 0h1v1H0z"/><path fill="none" d="M2 2h1v1H2z"/></svg>',
    );

    expect(layers.map((layer) => layer.fill)).toEqual(['#fff', null]);
  });

  it('rejects a file that is not SVG', () => {
    expect(() => svgLayers('niet echt svg')).toThrow(/geldige SVG/);
  });
});
