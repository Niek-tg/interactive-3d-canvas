import { describe, expect, it } from 'vitest';
import { centerModel, normal, rotate, type Model } from './geometry';
import { drawModel } from './renderer';

const TRIANGLE_MODEL: Model = {
  triangles: [
    {
      a: { x: 0, y: 0, z: 0 },
      b: { x: 10, y: 0, z: 0 },
      c: { x: 0, y: 10, z: 0 },
      color: [255, 255, 255],
    },
  ],
};

describe('rotate', () => {
  it('turns the x axis into depth at a quarter turn', () => {
    const rotated = rotate({ x: 1, y: 0, z: 0 }, Math.PI / 2, 0);

    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.z).toBeCloseTo(-1);
  });

  it('keeps lengths intact', () => {
    const rotated = rotate({ x: 3, y: 4, z: 5 }, 0.7, -0.4);

    expect(Math.hypot(rotated.x, rotated.y, rotated.z)).toBeCloseTo(Math.hypot(3, 4, 5));
  });
});

describe('normal', () => {
  it('points to +z for a counter-clockwise triangle', () => {
    const { x, y, z } = normal({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });

    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(1);
  });
});

describe('centerModel', () => {
  it('centres the bounding box on the origin', () => {
    const model: Model = { triangles: TRIANGLE_MODEL.triangles.map((triangle) => ({ ...triangle })) };
    const bounds = centerModel(model);

    expect(model.triangles[0].a).toEqual({ x: -5, y: -5, z: 0 });
    expect(bounds.halfWidth).toBeCloseTo(5);
    expect(bounds.halfHeight).toBeCloseTo(5);
  });

  it('refuses an empty model', () => {
    expect(() => centerModel({ triangles: [] })).toThrow(/geen zichtbare geometrie/);
  });
});

describe('drawModel', () => {
  const calls: string[] = [];
  const context = {
    clearRect: () => calls.push('clear'),
    beginPath: () => calls.push('begin'),
    moveTo: (x: number, y: number) => calls.push(`move ${x} ${y}`),
    lineTo: (x: number, y: number) => calls.push(`line ${x} ${y}`),
    closePath: () => calls.push('close'),
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;

  it('draws one path per visible triangle', () => {
    calls.length = 0;
    const count = drawModel(context, TRIANGLE_MODEL, { yaw: 0, pitch: 0, scale: 10 }, 100, 100);

    expect(count).toBe(1);
    expect(calls.filter((call) => call === 'fill')).toHaveLength(1);
    expect(calls[2]).toBe('move 50 50');
  });

  it('paints back faces before front faces', () => {
    const fills: string[] = [];
    const recorder = {
      ...context,
      fillStyle: '',
      fill(this: { fillStyle: string }) {
        fills.push(this.fillStyle);
      },
    } as unknown as CanvasRenderingContext2D & { fillStyle: string };

    const model: Model = {
      triangles: [
        { a: { x: 0, y: 0, z: 1 }, b: { x: 10, y: 0, z: 1 }, c: { x: 0, y: 10, z: 1 }, color: [255, 255, 255] },
        { a: { x: 0, y: 0, z: -1 }, b: { x: 0, y: 10, z: -1 }, c: { x: 10, y: 0, z: -1 }, color: [255, 255, 255] },
      ],
    };

    drawModel(recorder, model, { yaw: 0, pitch: 0, scale: 10 }, 100, 100);

    expect(fills).toHaveLength(2);
    // The back face is lit from behind, so it is the darker of the two.
    expect(fills[0]).not.toBe(fills[1]);
    expect(fills[0]).toBe('rgb(128, 128, 128)');
  });
});
