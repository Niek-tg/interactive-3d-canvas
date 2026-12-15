import { describe, expect, it, vi } from 'vitest';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import logoText from './assets/logo.svg?raw';
import { buildLogo } from './lib/logo';
import { normalise } from './lib/model';
import { swapRoot } from './viewer';

function model(): Group {
  return normalise(new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial()));
}

/** Geometry dispose spies of every mesh below an object. */
function disposeSpies(root: Group) {
  const spies: ReturnType<typeof vi.fn>[] = [];
  root.traverse((child) => {
    if (child instanceof Mesh) spies.push(vi.spyOn(child.geometry, 'dispose'));
  });
  return spies;
}

describe('swapRoot', () => {
  it('takes the cached logo out of the scene when an upload becomes the root', () => {
    const scene = new Scene();
    const logo = normalise(buildLogo(logoText));
    const logoGeometry = disposeSpies(logo);
    const upload = model();

    swapRoot(scene, null, logo, logo);
    expect(scene.children).toContain(logo);

    // Upload path of Viewer.loadFile(): the logo is the outgoing root.
    swapRoot(scene, logo, upload, logo);

    expect(scene.children).not.toContain(logo);
    expect(scene.children).toEqual([upload]);
    // Still cached for reset: nothing of the logo was disposed.
    expect(logoGeometry.every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('puts the same logo instance back on reset and disposes only the upload', () => {
    const scene = new Scene();
    const logo = normalise(buildLogo(logoText));
    const logoGeometry = disposeSpies(logo);
    const upload = model();
    const uploadGeometry = disposeSpies(upload);

    swapRoot(scene, null, logo, logo);
    swapRoot(scene, logo, upload, logo);
    // Viewer.showLogo() reuses this.logo.
    swapRoot(scene, upload, logo, logo);

    expect(scene.children).toEqual([logo]);
    expect(logoGeometry.every((spy) => spy.mock.calls.length === 0)).toBe(true);
    expect(uploadGeometry.every((spy) => spy.mock.calls.length === 1)).toBe(true);
  });

  it('does not pile up models across consecutive uploads', () => {
    const scene = new Scene();
    const logo = normalise(buildLogo(logoText));
    swapRoot(scene, null, logo, logo);

    const first = model();
    const second = model();
    const firstGeometry = disposeSpies(first);

    swapRoot(scene, logo, first, logo);
    swapRoot(scene, first, second, logo);

    expect(scene.children).toEqual([second]);
    expect(firstGeometry.every((spy) => spy.mock.calls.length === 1)).toBe(true);
  });
});
