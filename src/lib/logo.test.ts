import { describe, expect, it } from 'vitest';
import { Mesh, MeshPhysicalMaterial } from 'three';
import logoText from '../assets/logo.svg?raw';
import { LOGO_FRONT, buildLogo, buildSvgModel } from './logo';
import { countTriangles } from './model';

const SIMPLE_SVG = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#ff0000" d="M10 10 H90 V90 H10 Z M40 40 H60 V60 H40 Z" fill-rule="evenodd" />
  <path d="M0 0 H5 V5 H0 Z" />
</svg>`;

describe('buildLogo', () => {
  it('builds the four plaque layers of the reconstruction', () => {
    const logo = buildLogo(logoText);
    const meshes = logo.children.filter((child): child is Mesh => child instanceof Mesh);

    expect(meshes).toHaveLength(4);
    expect(Object.keys(LOGO_FRONT)).toHaveLength(4);
    meshes.forEach((mesh) => {
      expect(mesh.geometry).toBeDefined();
      const material = mesh.material as MeshPhysicalMaterial;
      expect(material.clearcoat).toBeGreaterThan(0);
      expect(material.metalness).toBe(0);
    });
  });

  it('keeps the beveled triangle budget', () => {
    const triangles = countTriangles(buildLogo(logoText));

    // 7.7k triangles with a bevel; the bevel is what catches the rim light.
    expect(triangles).toBeGreaterThan(6_000);
    expect(triangles).toBeLessThan(12_000);
  });

  it('flips SVG y-down into scene y-up once', () => {
    expect(buildLogo(logoText).scale.y).toBe(-1);
  });
});

describe('buildSvgModel', () => {
  it('extrudes an uploaded SVG per distinct fill', () => {
    const model = buildSvgModel(SIMPLE_SVG);
    const meshes = model.children.filter((child): child is Mesh => child instanceof Mesh);

    expect(meshes).toHaveLength(2);
    expect((meshes[0].material as MeshPhysicalMaterial).color.getHexString()).toBe('ff0000');
    // No fill attribute: falls back to the app accent.
    expect((meshes[1].material as MeshPhysicalMaterial).color.getHexString()).toBe('005576');
    expect(countTriangles(model)).toBeGreaterThan(0);
  });

  it('keeps a hole open in the extrusion', () => {
    const model = buildSvgModel(SIMPLE_SVG);
    const mesh = model.children[0] as Mesh;
    // A ring (outer square plus hole) has two cap rings and two walls, so it
    // needs well over the 12 triangles of a solid square.
    expect(mesh.geometry.attributes.position.count / 3).toBeGreaterThan(12);
  });

  it('rejects an SVG without drawable paths', () => {
    expect(() => buildSvgModel('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toThrow(/geen vlakken/);
  });
});
