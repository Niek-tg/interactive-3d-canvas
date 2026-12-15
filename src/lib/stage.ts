import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  type Texture,
  type WebGLRenderer,
} from 'three';

interface Dust {
  points: Points;
  positions: Float32Array;
  speeds: Float32Array;
  spreadY: number;
}

export interface Stage {
  group: Group;
  update(dt: number, animate: boolean): void;
  dispose(): void;
}

function canvasTexture(size: number, draw: (context: CanvasRenderingContext2D, size: number) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Je browser ondersteunt geen 2D-canvas.');
  draw(context, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function blobTexture(): Texture {
  return canvasTexture(256, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(9,34,46,0.55)');
    gradient.addColorStop(0.45, 'rgba(9,34,46,0.22)');
    gradient.addColorStop(1, 'rgba(9,34,46,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  });
}

function gridTexture(renderer: WebGLRenderer): Texture {
  const texture = canvasTexture(1024, (context, size) => {
    const cells = 24;
    const step = size / cells;
    context.strokeStyle = 'rgba(0, 85, 118, 0.12)';
    context.lineWidth = 1.4;
    for (let i = 0; i <= cells; i++) {
      const line = Math.round(i * step) + 0.5;
      context.beginPath();
      context.moveTo(line, 0);
      context.lineTo(line, size);
      context.stroke();
      context.beginPath();
      context.moveTo(0, line);
      context.lineTo(size, line);
      context.stroke();
    }
    // Dissolve the grid radially, so the plane never shows an edge.
    const fade = context.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.35, 'rgba(0,0,0,0.25)');
    fade.addColorStop(0.6, 'rgba(0,0,0,0.6)');
    fade.addColorStop(0.8, 'rgba(0,0,0,0.9)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = fade;
    context.fillRect(0, 0, size, size);
    context.globalCompositeOperation = 'source-over';
  });
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function dotTexture(): Texture {
  return canvasTexture(64, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  });
}

/** 300 grey-blue dust motes in two size layers; sparser and smaller on phones. */
function createDust(
  map: Texture,
  count: number,
  size: number,
  colour: number,
  opacity: number,
  spread: { x: number; y: number; z: number },
  offsetY: number,
): Dust {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spread.x;
    positions[i * 3 + 1] = Math.random() * spread.y;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread.z;
    speeds[i] = 0.006 + Math.random() * 0.014;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new PointsMaterial({
    size,
    map,
    color: colour,
    transparent: true,
    opacity,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new Points(geometry, material);
  points.position.y = offsetY;
  return { points, positions, speeds, spreadY: spread.y };
}

export function createStage(renderer: WebGLRenderer): Stage {
  const group = new Group();
  const compact = window.innerWidth <= 640;

  const ground = new Mesh(
    new PlaneGeometry(12, 12),
    new ShadowMaterial({ color: 0x0d2530, opacity: 0.09 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const blob = new Mesh(
    new PlaneGeometry(0.8, 0.2),
    new MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.2, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  group.add(blob);

  const grid = new Mesh(
    new PlaneGeometry(3.4, 3.4),
    new MeshBasicMaterial({ map: gridTexture(renderer), transparent: true, opacity: 0.6, depthWrite: false }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0.001;
  group.add(grid);

  const dot = dotTexture();
  const dust = createDust(dot, compact ? 120 : 240, 0.015, 0x6f8b9c, 0.6, { x: 4.2, y: 1.5, z: 2.4 }, -0.12);
  const motes = createDust(dot, compact ? 30 : 60, 0.03, 0x8098a7, 0.22, { x: 5.2, y: 2.0, z: 3.0 }, -0.18);
  group.add(dust.points, motes.points);

  return {
    group,
    update(dt, animate) {
      if (!animate) return;
      for (const layer of [dust, motes]) {
        const { positions, speeds, spreadY } = layer;
        for (let i = 0; i < speeds.length; i++) {
          const index = i * 3 + 1;
          positions[index] += speeds[i] * dt;
          if (positions[index] > spreadY) positions[index] -= spreadY;
        }
        (layer.points.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
      }
    },
    dispose() {
      group.traverse((object) => {
        const drawable = object as Mesh;
        if (!drawable.geometry) return;
        drawable.geometry.dispose();
        const materials = Array.isArray(drawable.material) ? drawable.material : [drawable.material];
        for (const material of materials) {
          const basic = material as MeshBasicMaterial;
          basic.map?.dispose();
          material.dispose();
        }
      });
    },
  };
}
