import { rgb } from 'd3-color';
import { normal, rotate, type Model, type Rgb, type Vec3 } from './geometry';

const LIGHT: Vec3 = { x: -0.35, y: 0.55, z: 0.76 };

export interface View {
  yaw: number;
  pitch: number;
  /** Pixels per model unit. */
  scale: number;
}

interface Face {
  depth: number;
  layer: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx: number;
  cy: number;
  fill: string;
}

function shade(base: Rgb, normalVector: Vec3): string {
  const diffuse = Math.max(0, normalVector.x * LIGHT.x + normalVector.y * LIGHT.y + normalVector.z * LIGHT.z);
  const factor = 0.45 + 0.55 * diffuse;
  return rgb(base[0] * factor, base[1] * factor, base[2] * factor).formatRgb();
}

/**
 * Paint the model with an orthographic projection and a painter's algorithm:
 * triangles are sorted back-to-front by their average depth and flat-shaded
 * against a fixed light.
 */
export function drawModel(
  context: CanvasRenderingContext2D,
  model: Model,
  view: View,
  width: number,
  height: number,
): number {
  const centreX = width / 2;
  const centreY = height / 2;
  const faces: Face[] = [];

  for (const triangle of model.triangles) {
    const a = rotate(triangle.a, view.yaw, view.pitch);
    const b = rotate(triangle.b, view.yaw, view.pitch);
    const c = rotate(triangle.c, view.yaw, view.pitch);

    const ax = centreX + a.x * view.scale;
    const ay = centreY - a.y * view.scale;
    const bx = centreX + b.x * view.scale;
    const by = centreY - b.y * view.scale;
    const cx = centreX + c.x * view.scale;
    const cy = centreY - c.y * view.scale;

    // Backface-free painter's algorithm: skip slivers that project to nothing.
    if (Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) < 0.05) continue;

    faces.push({
      depth: (a.z + b.z + c.z) / 3,
      layer: triangle.layer ?? 0,
      ax,
      ay,
      bx,
      by,
      cx,
      cy,
      fill: shade(triangle.color, normal(a, b, c)),
    });
  }

  // Stacked layers are painted in band order; when the model is viewed from
  // behind, that order reverses. Within a band, far triangles go first.
  const direction = Math.cos(view.yaw) * Math.cos(view.pitch) >= 0 ? 1 : -1;
  faces.sort((first, second) => (first.layer - second.layer) * direction || first.depth - second.depth);

  context.clearRect(0, 0, width, height);
  for (const face of faces) {
    context.beginPath();
    context.moveTo(face.ax, face.ay);
    context.lineTo(face.bx, face.by);
    context.lineTo(face.cx, face.cy);
    context.closePath();
    context.fillStyle = face.fill;
    context.fill();
    // Hairline stroke closes the antialiasing seams between neighbours.
    context.strokeStyle = face.fill;
    context.lineWidth = 0.75;
    context.stroke();
  }

  return faces.length;
}
