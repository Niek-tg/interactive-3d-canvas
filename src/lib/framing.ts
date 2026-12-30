import { Box3, MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';

export const TARGET = new Vector3(0, 0.24, 0);

export const POSE = { azimuth: -0.22, polar: 1.28 };

export const MIN_POLAR = 0.55;
export const MAX_POLAR = 1.48;

export const FLOAT_HEIGHT = 0.06;

export function directionFor(polar: number, azimuth: number): Vector3 {
  return new Vector3(
    Math.sin(polar) * Math.sin(azimuth),
    Math.cos(polar),
    Math.sin(polar) * Math.cos(azimuth),
  ).normalize();
}

export function fitDistance(
  box: Box3,
  camera: PerspectiveCamera,
  padding: number,
  direction: Vector3 = directionFor(POSE.polar, POSE.azimuth),
): number {
  const tanVertical = Math.tan(MathUtils.degToRad(camera.fov) / 2);
  const tanHorizontal = tanVertical * camera.aspect;

  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize();
  const up = new Vector3().crossVectors(direction, right).normalize();

  let need = 0;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const corner = new Vector3(x, y, z).sub(TARGET);
        const depth = corner.dot(direction);
        need = Math.max(
          need,
          Math.abs(corner.dot(right)) / tanHorizontal + depth,
          Math.abs(corner.dot(up)) / tanVertical + depth,
        );
      }
    }
  }
  return need * padding;
}

export function stepSpherical(offset: Vector3, dAzimuth: number, dPolar: number): Vector3 {
  const spherical = new Spherical().setFromVector3(offset);
  spherical.theta += dAzimuth;
  spherical.phi = MathUtils.clamp(spherical.phi + dPolar, MIN_POLAR, MAX_POLAR);
  return new Vector3().setFromSpherical(spherical);
}
