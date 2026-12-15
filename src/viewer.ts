import {
  ACESFilmicToneMapping,
  Box3,
  Group,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import logoText from './assets/logo.svg?raw';
import { MAX_POLAR, MIN_POLAR, POSE, TARGET, directionFor, fitDistance, stepSpherical } from './lib/framing';
import { createLighting, type LightRig } from './lib/lighting';
import { buildLogo } from './lib/logo';
import { createModelFromFile, disposeObject, normalise } from './lib/model';
import { createStage, type Stage } from './lib/stage';

const KEY_STEP = 0.09;
const ZOOM_STEP = 1.1;
const IDLE_DELAY = 1200;
const IDLE_RAMP = 600;
const ACTIVE_WINDOW = 1000;
const IDLE_FRAME_MS = 33;

/**
 * Swap the shown root: detach the outgoing one, attach the incoming one. The
 * cached logo only leaves the scene so it can be reused on reset; a user model
 * is disposed.
 */
export function swapRoot(scene: Scene, previous: Group | null, next: Group, logo: Group | null): void {
  if (previous && previous !== next) {
    scene.remove(previous);
    if (previous !== logo) disposeObject(previous);
  }
  if (!next.parent) scene.add(next);
}

export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly lights: LightRig;
  private readonly stage: Stage;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  private root: Group | null = null;
  private logo: Group | null = null;
  private fit = 1.6;
  private lastInput = 0;
  private lastRender = 0;
  private previousFrame = 0;
  private elapsed = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly container: HTMLElement,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearAlpha(0);
    this.renderer.outputColorSpace = 'srgb';
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.camera = new PerspectiveCamera(30, 1, 0.1, 60);
    this.camera.position.copy(TARGET).addScaledVector(directionFor(POSE.polar, POSE.azimuth), 3);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = this.reduced.matches ? 1 : 0.055;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.85;
    this.controls.minPolarAngle = MIN_POLAR;
    this.controls.maxPolarAngle = MAX_POLAR;
    this.controls.target.copy(TARGET);

    this.lights = createLighting(this.renderer, this.scene, window.innerWidth <= 640);
    this.stage = createStage(this.renderer);
    this.scene.add(this.stage.group);

    this.controls.addEventListener('start', this.wake);
    this.controls.addEventListener('end', this.wake);
    this.controls.addEventListener('change', this.wake);
    canvas.addEventListener('keydown', this.onKeyDown);
    this.reduced.addEventListener('change', this.onMotionPreference);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.wake();
    requestAnimationFrame(this.tick);
  }

  /** Start model: the bundled logo reconstruction. */
  showLogo(): void {
    this.logo ??= normalise(buildLogo(logoText));
    this.setRoot(this.logo);
  }

  /** Show a user file. Rejects with a Dutch message and keeps the current model. */
  async loadFile(file: File, signal?: AbortSignal): Promise<void> {
    const model = await createModelFromFile(file);
    // Cancelled (reset or a newer upload): drop the result instead of replacing
    // what the viewer currently shows.
    if (signal?.aborted) {
      disposeObject(model);
      return;
    }
    this.setRoot(normalise(model));
  }

  private size(): { width: number; height: number } {
    return { width: this.container.clientWidth, height: this.container.clientHeight };
  }

  private setRoot(root: Group): void {
    swapRoot(this.scene, this.root, root, this.logo);

    root.rotation.y = 0;
    root.position.set(0, 0, 0);
    if (!root.parent) this.scene.add(root);
    this.root = root;
    this.reframe();
    this.wake();
  }

  private resize(): void {
    const { width, height } = this.size();
    if (!width || !height) return;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.lights.setCompact(width <= 640);
    this.reframe();
  }

  /** Recompute the camera distance for the current model and stage aspect. */
  private reframe(): void {
    if (!this.root) return;
    const { width, height } = this.size();
    if (!width || !height) return;

    const offset = this.camera.position.clone().sub(TARGET);
    const direction = offset.lengthSq() > 0 ? offset.normalize() : directionFor(POSE.polar, POSE.azimuth);
    const aspect = width / height;
    const portrait = aspect < 0.95;

    this.camera.aspect = aspect;
    this.camera.fov = portrait ? 34 : 30;
    this.camera.updateProjectionMatrix();

    this.fit = fitDistance(new Box3().setFromObject(this.root), this.camera, portrait ? 1.06 : 1.26, direction);
    this.camera.position.copy(TARGET).addScaledVector(direction, this.fit);
    this.controls.minDistance = this.fit * 0.45;
    this.controls.maxDistance = this.fit * 2.6;
    this.controls.update();
    this.render();
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
    this.lastRender = performance.now();
  }

  private readonly wake = (): void => {
    this.lastInput = performance.now();
  };

  private readonly onMotionPreference = (): void => {
    this.controls.dampingFactor = this.reduced.matches ? 1 : 0.055;
    this.wake();
  };

  private readonly tick = (now: number): void => {
    requestAnimationFrame(this.tick);
    if (document.hidden) return;

    const dt = this.previousFrame === 0 ? 0 : Math.min((now - this.previousFrame) / 1000, 0.1);
    this.previousFrame = now;
    this.elapsed += dt;

    const active = now - this.lastInput < ACTIVE_WINDOW;
    if (!active && this.reduced.matches) return;
    if (!active && now - this.lastRender < IDLE_FRAME_MS) return;

    const idle = this.reduced.matches ? 0 : MathUtils.clamp((now - this.lastInput - IDLE_DELAY) / IDLE_RAMP, 0, 1);
    const eased = idle * idle * (3 - 2 * idle);

    if (this.root) {
      this.root.rotation.y = Math.sin((this.elapsed / 11) * Math.PI * 2) * 0.05 * eased;
      this.root.position.y = Math.sin((this.elapsed / 7.5) * Math.PI * 2) * 0.006 * eased;
    }

    this.stage.update(dt, !this.reduced.matches);
    this.controls.update();
    this.render();
  };

  private orbit(dAzimuth: number, dPolar: number): void {
    const offset = this.camera.position.clone().sub(TARGET);
    this.camera.position.copy(TARGET).add(stepSpherical(offset, dAzimuth, dPolar));
    this.controls.update();
    this.render();
  }

  private zoom(factor: number): void {
    const offset: Vector3 = this.camera.position.clone().sub(TARGET);
    const distance = MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(TARGET).add(offset.setLength(distance));
    this.controls.update();
    this.render();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    switch (event.key) {
      case 'ArrowLeft':
        this.orbit(-KEY_STEP, 0);
        break;
      case 'ArrowRight':
        this.orbit(KEY_STEP, 0);
        break;
      case 'ArrowUp':
        this.orbit(0, -KEY_STEP);
        break;
      case 'ArrowDown':
        this.orbit(0, KEY_STEP);
        break;
      case '+':
      case '=':
        this.zoom(1 / ZOOM_STEP);
        break;
      case '-':
      case '_':
        this.zoom(ZOOM_STEP);
        break;
      default:
        return;
    }
    this.wake();
    event.preventDefault();
  };
}
