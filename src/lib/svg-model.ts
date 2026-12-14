import { color } from 'd3-color';
import logoSvg from '../assets/logo.svg?raw';
import { extrude, type ExtrudeOptions, type Point, toPolygons } from './extrude';
import type { Model, Rgb } from './geometry';
import { flattenPath, svgLayers, type SvgLayer } from './svg-path';

const ACCENT: Rgb = [0, 85, 118];

/** Solid colours for the gradient fills of the logo reconstruction. */
const LOGO_FILLS: Record<string, Rgb> = {
  'url(#brand-green)': [94, 139, 44],
  'url(#brand-orange)': [230, 110, 0],
  'url(#brand-red)': [132, 18, 23],
  '#fff': [255, 255, 255],
  '#ffffff': [255, 255, 255],
};

/** Front-face height per plaque layer, so overlapping layers never z-fight. */
const LOGO_FRONT: Record<string, number> = {
  'url(#brand-green)': 18.5,
  'url(#brand-orange)': 17,
  'url(#brand-red)': 19,
  '#fff': 20.5,
  '#ffffff': 20.5,
};

/** Paint order of the stacked plaque layers, back to front. */
const LOGO_LAYER: Record<string, number> = {
  'url(#brand-orange)': 0,
  'url(#brand-green)': 1,
  'url(#brand-red)': 2,
  '#fff': 3,
  '#ffffff': 3,
};

const PLAQUE_DEPTH = 16;
const LETTER_DEPTH = 4;
const LETTER_SAMPLES = 4;

interface Prepared {
  fill: string | null;
  polygons: ReturnType<typeof toPolygons>;
}

/** SVG y grows downwards; the 3D scene is y-up. */
function flipY(polygons: ReturnType<typeof toPolygons>): ReturnType<typeof toPolygons> {
  const mirror = (ring: Point[]): Point[] => ring.map(([x, y]): Point => [x, -y]);
  return polygons.map((polygon) => ({ outer: mirror(polygon.outer), holes: polygon.holes.map(mirror) }));
}

function prepare(layers: SvgLayer[], samples: number): Prepared[] {
  return layers
    .map((layer) => ({
      fill: layer.fill,
      polygons: flipY(toPolygons(flattenPath(layer.pathData, layer.transform, samples))),
    }))
    .filter((layer) => layer.polygons.length > 0);
}

function extent(layers: Prepared[]): number {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const layer of layers) {
    for (const { outer } of layer.polygons) {
      for (const [x, y] of outer as Point[]) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  return Number.isFinite(minX) ? Math.max(maxX - minX, maxY - minY) : 0;
}

function parseColour(fill: string | null): Rgb {
  if (!fill) return ACCENT;
  const parsed = color(fill)?.rgb();
  return parsed ? [parsed.r, parsed.g, parsed.b] : ACCENT;
}

/** The bundled Alliander reconstruction, extruded into a shallow relief. */
export function createLogoModel(): Model {
  const layers = prepare(svgLayers(logoSvg), LETTER_SAMPLES);
  if (layers.length === 0) throw new Error('Het logo kon niet worden opgebouwd.');

  const model: Model = { triangles: [] };
  for (const layer of layers) {
    const fill = layer.fill?.toLowerCase() ?? '';
    const letters = fill === '#fff' || fill === '#ffffff';
    const depth = letters ? LETTER_DEPTH : PLAQUE_DEPTH;
    const front = LOGO_FRONT[fill] ?? 18;
    const options: ExtrudeOptions = {
      depth,
      z: front - depth,
      color: LOGO_FILLS[fill] ?? LOGO_FILLS['url(#brand-green)'],
      layer: LOGO_LAYER[fill] ?? 1,
    };
    for (const polygon of layer.polygons) model.triangles.push(...extrude(polygon, options));
  }
  return model;
}

/** An uploaded SVG, extruded with its own fills (or the accent colour). */
export function createSvgModel(svgText: string): Model {
  const layers = prepare(svgLayers(svgText), 8);
  if (layers.length === 0) throw new Error('Dit SVG-bestand bevat geen vlakken.');

  const depth = Math.max(0.5, extent(layers) * 0.15);
  const model: Model = { triangles: [] };
  for (const layer of layers) {
    const options: ExtrudeOptions = { depth, color: parseColour(layer.fill) };
    for (const polygon of layer.polygons) model.triangles.push(...extrude(polygon, options));
  }
  return model;
}
