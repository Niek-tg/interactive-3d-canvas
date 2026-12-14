import svgpath from 'svgpath';
import type { Point } from './extrude';

const SAMPLES = 10;

function distinct(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const point of points) {
    const last = out.at(-1);
    if (!last || Math.hypot(last[0] - point[0], last[1] - point[1]) > 1e-6) out.push(point);
  }
  const first = out[0];
  const last = out.at(-1);
  if (first && last && out.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) out.pop();
  return out;
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

function quadAt(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
}

/**
 * Flatten an SVG path into closed subpaths. Arcs are converted to cubic
 * beziers first, so curves are sampled uniformly instead of kept as control
 * points.
 */
export function flattenPath(d: string, transform?: string | null, samples = SAMPLES): Point[][] {
  if (!d.trim()) return [];

  let path = svgpath(d).abs().unarc().unshort();
  // svgpath applies transforms lazily on serialisation, so round-trip once.
  if (transform) path = svgpath(path.transform(transform).toString());

  const rings: Point[][] = [];
  let ring: Point[] = [];
  let cursor: Point = [0, 0];
  let start: Point = [0, 0];

  const finish = (): void => {
    const cleaned = distinct(ring);
    if (cleaned.length >= 3) rings.push(cleaned);
    ring = [];
  };

  for (const segment of path.segments) {
    const [command] = segment;
    switch (command) {
      case 'M':
        finish();
        cursor = [segment[1], segment[2]];
        start = cursor;
        ring = [cursor];
        break;
      case 'L':
        cursor = [segment[1], segment[2]];
        ring.push(cursor);
        break;
      case 'H':
        cursor = [segment[1], cursor[1]];
        ring.push(cursor);
        break;
      case 'V':
        cursor = [cursor[0], segment[1]];
        ring.push(cursor);
        break;
      case 'C': {
        const p1: Point = [segment[1], segment[2]];
        const p2: Point = [segment[3], segment[4]];
        const p3: Point = [segment[5], segment[6]];
        for (let i = 1; i <= samples; i++) ring.push(cubicAt(cursor, p1, p2, p3, i / samples));
        cursor = p3;
        break;
      }
      case 'Q': {
        const p1: Point = [segment[1], segment[2]];
        const p2: Point = [segment[3], segment[4]];
        for (let i = 1; i <= samples; i++) ring.push(quadAt(cursor, p1, p2, i / samples));
        cursor = p2;
        break;
      }
      case 'Z':
        cursor = start;
        finish();
        break;
      default:
        break;
    }
  }
  finish();

  return rings;
}

function inheritedFill(element: Element): string | null {
  let node: Element | null = element;
  while (node) {
    const fill = node.getAttribute('fill');
    if (fill && fill !== 'inherit' && fill !== 'none') return fill;
    if (node.getAttribute('fill') === 'none') return null;
    node = node.parentElement;
  }
  return null;
}

export interface SvgLayer {
  fill: string | null;
  pathData: string;
  transform: string | null;
}

/** Read the drawable layers of an SVG document in document order. */
export function svgLayers(svgText: string): SvgLayer[] {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('Dit bestand is geen geldige SVG.');

  const layers: SvgLayer[] = [];
  for (const element of doc.querySelectorAll('path')) {
    const pathData = element.getAttribute('d');
    if (!pathData) continue;
    layers.push({ fill: inheritedFill(element), pathData, transform: element.getAttribute('transform') });
  }

  if (layers.length === 0) throw new Error('Dit SVG-bestand bevat geen paden.');
  return layers;
}
