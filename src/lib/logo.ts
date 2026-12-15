import {
  Box2,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  type ColorRepresentation,
  type Shape,
} from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

/** Front-face height per plaque layer, so overlapping layers never z-fight. */
export const LOGO_FRONT: Record<string, number> = {
  green: 18.5,
  orange: 17,
  red: 19,
  white: 20.5,
};

const DEPTH: Record<string, number> = { green: 16, orange: 16, red: 16, white: 4 };

/** Base colours, deliberately darker than the brand hex: ACES lightens them (§6 of DESIGN-v2). */
const COLOUR: Record<string, number> = {
  green: 0x527a24,
  orange: 0xdc5600,
  red: 0x7d0f19,
  white: 0xfbfbf9,
};

const ROUGHNESS: Record<string, number> = { green: 0.44, orange: 0.42, red: 0.44, white: 0.52 };

export const ACCENT = 0x005576;
const BEVEL = 0.35;
const CURVE_SEGMENTS = 6;

export function physicalMaterial(colour: ColorRepresentation, roughness: number): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: colour,
    roughness,
    metalness: 0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.55,
  });
}

function extrude(shapes: Shape[], depth: number): ExtrudeGeometry {
  return new ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelOffset: 0,
    bevelSegments: 2,
    curveSegments: CURVE_SEGMENTS,
  });
}

/** Map a path fill of the reconstruction onto one of the four plaque layers. */
function layerKey(fill: string): keyof typeof LOGO_FRONT {
  if (fill.includes('brand-green')) return 'green';
  if (fill.includes('brand-orange')) return 'orange';
  if (fill.includes('brand-red')) return 'red';
  return 'white';
}

function fillOf(path: { userData?: { node?: Element | null } }): string {
  return (path.userData?.node?.getAttribute('fill') ?? '').trim().toLowerCase();
}

/** A fill we cannot resolve (gradient reference, image) falls back to the app accent. */
function colourFor(fill: string): ColorRepresentation {
  if (!fill || fill.startsWith('url(')) return ACCENT;
  try {
    return new Color().setStyle(fill);
  } catch {
    return ACCENT;
  }
}

function extentOf(shapes: Shape[]): number {
  const box = new Box2();
  for (const shape of shapes) {
    for (const point of shape.getPoints(4)) box.expandByPoint(point);
    for (const hole of shape.holes) for (const point of hole.getPoints(4)) box.expandByPoint(point);
  }
  if (box.isEmpty()) return 0;
  return Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
}

/** The bundled reconstruction as a four-layer beveled relief. */
export function buildLogo(svgText: string): Group {
  const group = new Group();
  for (const path of new SVGLoader().parse(svgText).paths) {
    const key = layerKey(fillOf(path));
    const shapes = path.toShapes();
    if (shapes.length === 0) continue;

    const mesh = new Mesh(extrude(shapes, DEPTH[key]), physicalMaterial(COLOUR[key], ROUGHNESS[key]));
    mesh.position.z = LOGO_FRONT[key] - DEPTH[key];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (group.children.length === 0) throw new Error('De SVG bevat geen vlakken om te extruderen.');
  group.scale.y = -1; // SVG y grows downwards, the scene is y-up
  return group;
}

/** An uploaded SVG: one extruded material per distinct fill, accent for unfilled paths. */
export function buildSvgModel(svgText: string): Group {
  const layers = new SVGLoader()
    .parse(svgText)
    .paths.map((path) => ({ fill: fillOf(path), shapes: path.toShapes() }))
    .filter((layer) => layer.shapes.length > 0);

  if (layers.length === 0) throw new Error('Dit SVG-bestand bevat geen vlakken.');

  const extent = Math.max(...layers.map((layer) => extentOf(layer.shapes)));
  const depth = extent > 0 ? extent * 0.15 : 0.5;

  const materials = new Map<string, MeshPhysicalMaterial>();
  const group = new Group();
  for (const layer of layers) {
    let material = materials.get(layer.fill);
    if (!material) {
      material = physicalMaterial(colourFor(layer.fill), 0.44);
      materials.set(layer.fill, material);
    }
    const mesh = new Mesh(extrude(layer.shapes, depth), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  group.scale.y = -1;
  return group;
}
