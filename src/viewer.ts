import { select } from 'd3-selection';
import { centerModel, type Model, rotate } from './lib/geometry';
import { drawModel } from './lib/renderer';
import { createLogoModel, createSvgModel } from './lib/svg-model';

const KEY_STEP = 0.09;
const DRAG_STEP = 0.008;
const PITCH_LIMIT = 1.2;
const MAX_TRIANGLES = 300_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class Viewer {
  private readonly context: CanvasRenderingContext2D;
  private model: Model | null = null;
  private yaw = -0.32;
  private pitch = 0.24;
  private scale = 1;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;
  private frame = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly container: HTMLElement,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Je browser ondersteunt geen canvas.');
    this.context = context;

    select(canvas)
      .on('pointerdown', this.onPointerDown)
      .on('pointermove', this.onPointerMove)
      .on('pointerup pointercancel', this.onPointerUp)
      .on('keydown', this.onKeyDown)
      .on('wheel', this.onWheel, { passive: false });

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  showLogo(): void {
    this.setModel(createLogoModel());
  }

  /** Show a user file. Rejects with a Dutch message when the file is unusable. */
  async loadFile(file: File): Promise<void> {
    const name = file.name.toLowerCase();
    const buffer = await file.arrayBuffer();
    let model: Model;

    if (name.endsWith('.svg')) {
      model = createSvgModel(new TextDecoder().decode(buffer));
    } else if (name.endsWith('.stl')) {
      const { parseStl } = await import('./lib/stl');
      model = parseStl(buffer);
    } else if (name.endsWith('.gltf') || name.endsWith('.glb')) {
      const { parseGltf } = await import('./lib/gltf');
      model = parseGltf(buffer);
    } else {
      throw new Error('Kies een SVG-, STL-, glTF- of GLB-bestand.');
    }

    this.setModel(model);
  }

  private setModel(model: Model): void {
    if (model.triangles.length > MAX_TRIANGLES) {
      throw new Error('Dit model is te groot om te tonen (meer dan 300.000 driehoeken).');
    }

    centerModel(model);
    this.model = model;
    this.yaw = -0.32;
    this.pitch = 0.24;
    this.scale = this.fitScale();
    this.draw();
  }

  private size(): { width: number; height: number } {
    return { width: this.container.clientWidth, height: this.container.clientHeight };
  }

  private fitScale(): number {
    if (!this.model) return 1;

    const { width, height } = this.size();
    let maxX = 0;
    let maxY = 0;

    for (const triangle of this.model.triangles) {
      for (const point of [triangle.a, triangle.b, triangle.c]) {
        const rotated = rotate(point, this.yaw, this.pitch);
        maxX = Math.max(maxX, Math.abs(rotated.x));
        maxY = Math.max(maxY, Math.abs(rotated.y));
      }
    }

    const scaleX = maxX > 0 ? (width * 0.44) / maxX : Infinity;
    const scaleY = maxY > 0 ? (height * 0.44) / maxY : Infinity;
    return Math.min(scaleX, scaleY);
  }

  private resize(): void {
    const { width, height } = this.size();
    if (width === 0 || height === 0) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);

    if (this.model) {
      this.scale = this.fitScale();
      this.draw();
    }
  }

  private schedule(): void {
    if (this.frame !== 0) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private draw(): void {
    if (!this.model) return;
    const { width, height } = this.size();
    drawModel(this.context, this.model, { yaw: this.yaw, pitch: this.pitch, scale: this.scale }, width, height);
  }

  private zoomBy(factor: number): void {
    const fit = this.fitScale();
    const next = clamp(this.scale * factor, fit * 0.4, fit * 4);
    if (Math.abs(next - this.scale) < 1e-4) return;
    this.scale = next;
    this.schedule();
  }

  private distanceBetweenPointers(): number {
    const points = [...this.pointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 2) this.pinchDistance = this.distanceBetweenPointers();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;

    const current = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, current);

    if (this.pointers.size >= 2) {
      const distance = this.distanceBetweenPointers();
      if (this.pinchDistance > 0 && distance > 0) this.zoomBy(distance / this.pinchDistance);
      this.pinchDistance = distance;
      return;
    }

    this.yaw += (current.x - previous.x) * DRAG_STEP;
    this.pitch = clamp(this.pitch + (current.y - previous.y) * DRAG_STEP, -PITCH_LIMIT, PITCH_LIMIT);
    this.schedule();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.pinchDistance = 0;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.zoomBy(Math.exp(-event.deltaY * 0.0015));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    switch (event.key) {
      case 'ArrowLeft':
        this.yaw -= KEY_STEP;
        break;
      case 'ArrowRight':
        this.yaw += KEY_STEP;
        break;
      case 'ArrowUp':
        this.pitch = clamp(this.pitch - KEY_STEP, -PITCH_LIMIT, PITCH_LIMIT);
        break;
      case 'ArrowDown':
        this.pitch = clamp(this.pitch + KEY_STEP, -PITCH_LIMIT, PITCH_LIMIT);
        break;
      case '+':
      case '=':
        this.zoomBy(1.1);
        break;
      case '-':
        this.zoomBy(0.9);
        break;
      default:
        return;
    }

    event.preventDefault();
    this.schedule();
  };
}
