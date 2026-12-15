import { describe, expect, it } from 'vitest';
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { MAX_POLAR, MIN_POLAR, POSE, TARGET, directionFor, fitDistance, stepSpherical } from './framing';

const MODEL_BOX = new Box3(new Vector3(-0.5, 0.06, -0.02), new Vector3(0.5, 0.6, 0.02));

function projectCorners(distance: number, aspect: number): Vector3[] {
  const camera = new PerspectiveCamera(30, aspect, 0.1, 60);
  camera.position.copy(TARGET).addScaledVector(directionFor(POSE.polar, POSE.azimuth), distance);
  camera.lookAt(TARGET);
  camera.updateMatrixWorld(true);

  const corners: Vector3[] = [];
  for (const x of [MODEL_BOX.min.x, MODEL_BOX.max.x]) {
    for (const y of [MODEL_BOX.min.y, MODEL_BOX.max.y]) {
      for (const z of [MODEL_BOX.min.z, MODEL_BOX.max.z]) {
        corners.push(new Vector3(x, y, z).project(camera));
      }
    }
  }
  return corners;
}

describe('rotation matrix', () => {
  it('turns the view direction a quarter turn around Y', () => {
    const rotated = new Vector3(0, 0, 1).applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2));

    expect(rotated.x).toBeCloseTo(1);
    expect(rotated.y).toBeCloseTo(0);
    expect(rotated.z).toBeCloseTo(0);
  });

  it('keeps lengths intact and composes pitch after yaw', () => {
    const matrix = new Matrix4().makeRotationY(0.4).multiply(new Matrix4().makeRotationX(-0.3));
    const rotated = new Vector3(3, 4, 5).applyMatrix4(matrix);

    expect(rotated.length()).toBeCloseTo(Math.hypot(3, 4, 5));
  });
});

describe('stepSpherical', () => {
  it('matches the rotation matrix convention', () => {
    const moved = stepSpherical(new Vector3(0, 0, 1), Math.PI / 2, 0);

    expect(moved.x).toBeCloseTo(1);
    expect(moved.z).toBeCloseTo(0);
  });

  it('clamps the polar angle so the camera stays above the floor', () => {
    expect(stepSpherical(new Vector3(0, 1, 0), 0, -1).y).toBeCloseTo(Math.cos(MIN_POLAR));
    expect(stepSpherical(new Vector3(1, 0, 0), 0, 3).y).toBeCloseTo(Math.cos(MAX_POLAR));
  });
});

describe('fitDistance', () => {
  const camera = new PerspectiveCamera(30, 1.6, 0.1, 60);

  it('puts every model corner inside the view', () => {
    const distance = fitDistance(MODEL_BOX, camera, 1.26);
    const corners = projectCorners(distance, 1.6);

    expect(distance).toBeGreaterThan(0);
    for (const corner of corners) {
      expect(Math.abs(corner.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(corner.y)).toBeLessThanOrEqual(1);
    }
  });

  it('backs off further for a portrait stage', () => {
    const landscape = fitDistance(MODEL_BOX, new PerspectiveCamera(30, 1.6, 0.1, 60), 1.26);
    const portrait = fitDistance(MODEL_BOX, new PerspectiveCamera(34, 0.6, 0.1, 60), 1.06);

    expect(portrait).toBeGreaterThan(landscape);
  });

  it('scales with the padding factor', () => {
    const tight = fitDistance(MODEL_BOX, camera, 1);
    const roomy = fitDistance(MODEL_BOX, camera, 1.26);

    expect(roomy / tight).toBeCloseTo(1.26);
  });
});
