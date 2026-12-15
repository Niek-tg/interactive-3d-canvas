import { Box3, MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';

/** Fixed camera target; the model is normalised so its centre sits on y ≈ 0.24. */
export const TARGET = new Vector3(0, 0.24, 0);

/** Fixed camera pose: the logo must read the same at every breakpoint. */
export const POSE = { azimuth: -0.22, polar: 1.28 };

export const MIN_POLAR = 0.55;
export const MAX_POLAR = 1.48;

/** The normalised model floats this far above the shadow plane. */
export const FLOAT_HEIGHT = 0.06;

/** Unit direction from the target towards the camera. */
export function directionFor(polar: number, azimuth: number): Vector3 {
  return new Vector3(
    Math.sin(polar) * Math.sin(azimuth),
    Math.cos(polar),
    Math.sin(polar) * Math.cos(azimuth),
  ).normalize();
}

/**
 * Distance at which every corner of `box` sits inside the view frustum, with
 * `padding` as headroom. Corner-projected instead of fit-to-height so a wide
 * logo, a tall STL and a portrait phone all use the same pose.
 */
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

/** Move a camera offset (camera minus target) around the target, clamped to the pose limits. */
export function stepSpherical(offset: Vector3, dAzimuth: number, dPolar: number): Vector3 {
  const spherical = new Spherical().setFromVector3(offset);
  spherical.theta += dAzimuth;
  spherical.phi = MathUtils.clamp(spherical.phi + dPolar, MIN_POLAR, MAX_POLAR);
  return new Vector3().setFromSpherical(spherical);
}
