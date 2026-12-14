export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A solid colour in 0-255 RGB. */
export type Rgb = [number, number, number];

export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  color: Rgb;
  /**
   * Painter's-algorithm band for stacked layers (logo plaques). Triangles in a
   * lower band are painted first; undefined means band 0.
   */
  layer?: number;
}

export interface Model {
  triangles: Triangle[];
}

export interface Bounds {
  radius: number;
  halfWidth: number;
  halfHeight: number;
}

/**
 * Rotate a point for the orthographic camera: yaw around the Y axis, then
 * pitch around the X axis. Larger z is closer to the viewer.
 */
export function rotate(point: Vec3, yaw: number, pitch: number): Vec3 {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const x1 = point.x * cosYaw + point.z * sinYaw;
  const z1 = -point.x * sinYaw + point.z * cosYaw;

  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return {
    x: x1,
    y: point.y * cosPitch - z1 * sinPitch,
    z: point.y * sinPitch + z1 * cosPitch,
  };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function normal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const n = cross(sub(b, a), sub(c, a));
  const length = Math.hypot(n.x, n.y, n.z) || 1;
  return { x: n.x / length, y: n.y / length, z: n.z / length };
}

/** Move the model so its bounding-box centre sits on the origin. */
export function centerModel(model: Model): Bounds {
  if (model.triangles.length === 0) throw new Error('Het model bevat geen zichtbare geometrie.');

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const triangle of model.triangles) {
    for (const point of [triangle.a, triangle.b, triangle.c]) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      minZ = Math.min(minZ, point.z);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
      maxZ = Math.max(maxZ, point.z);
    }
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;

  for (const triangle of model.triangles) {
    triangle.a = { x: triangle.a.x - cx, y: triangle.a.y - cy, z: triangle.a.z - cz };
    triangle.b = { x: triangle.b.x - cx, y: triangle.b.y - cy, z: triangle.b.z - cz };
    triangle.c = { x: triangle.c.x - cx, y: triangle.c.y - cy, z: triangle.c.z - cz };
  }

  return {
    radius: Math.hypot(maxX - cx, maxY - cy, maxZ - cz),
    halfWidth: (maxX - minX) / 2,
    halfHeight: (maxY - minY) / 2,
  };
}

export function bounds(model: Model): Bounds {
  return centerModel({ triangles: model.triangles.map((t) => ({ ...t })) });
}
