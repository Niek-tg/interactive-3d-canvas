import { describe, expect, it } from 'vitest';
import { centerModel } from './geometry';
import { createLogoModel, createSvgModel } from './svg-model';

describe('createLogoModel', () => {
  it('extrudes every logo layer into triangles', () => {
    const model = createLogoModel();
    const colours = new Set(model.triangles.map((triangle) => triangle.color.join(',')));

    expect(model.triangles.length).toBeGreaterThan(100);
    expect(colours.has('94,139,44')).toBe(true); // brand green
    expect(colours.has('230,110,0')).toBe(true); // orange band
    expect(colours.has('255,255,255')).toBe(true); // wordmark
  });

  it('keeps the logo proportions', () => {
    const model = createLogoModel();
    const bounds = centerModel(model);

    // The reconstruction viewBox is 520 x 199.
    expect(bounds.halfWidth * 2).toBeCloseTo(520, 0);
    expect(bounds.halfHeight * 2).toBeCloseTo(199, 0);
  });
});

describe('createSvgModel', () => {
  it('uses the fill colour of the uploaded SVG', () => {
    const model = createSvgModel(
      '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#ff0000" d="M0 0h10v10H0z"/></svg>',
    );

    expect(model.triangles[0].color).toEqual([255, 0, 0]);
  });

  it('falls back to the accent colour for gradient fills', () => {
    const model = createSvgModel(
      '<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(#x)" d="M0 0h10v10H0z"/></svg>',
    );

    expect(model.triangles[0].color).toEqual([0, 85, 118]);
  });

  it('rejects SVG without drawable paths', () => {
    expect(() => createSvgModel('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>')).toThrow(/geen paden/);
  });
});
