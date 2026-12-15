import './style.css';
import { Viewer } from './viewer';

const LOGO_NAME = 'Logo (reconstructie)';

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Element ${selector} ontbreekt.`);
  return found;
}

const canvas = el<HTMLCanvasElement>('#scene');
const viewerEl = el<HTMLElement>('#viewer');
const status = el<HTMLElement>('#status');
const errorBox = el<HTMLElement>('#error');
const fileInput = el<HTMLInputElement>('#file');
const pickButton = el<HTMLButtonElement>('#pick');
const resetButton = el<HTMLButtonElement>('#reset');
const currentLabel = el<HTMLElement>('#current');
const fallback = el<HTMLElement>('#fallback');

let viewer: Viewer | null = null;
let request = 0;
let pending: AbortController | null = null;

function cancelPending(): void {
  pending?.abort();
  pending = null;
}

function setStatus(text: string, busy = false): void {
  status.textContent = text;
  status.hidden = text === '';
  viewerEl.setAttribute('aria-busy', String(busy));
}

function showError(message: string): void {
  errorBox.textContent = message;
  errorBox.hidden = message === '';
}

async function openFile(file: File): Promise<void> {
  if (!viewer) return;
  const token = ++request;
  cancelPending();
  const controller = new AbortController();
  pending = controller;

  showError('');
  setStatus('Bestand laden…', true);
  pickButton.disabled = true;

  try {
    await viewer.loadFile(file, controller.signal);
    if (token !== request) return;
    currentLabel.textContent = file.name;
    resetButton.hidden = false;
  } catch (error) {
    if (token !== request) return;
    showError(error instanceof Error ? error.message : 'Dit bestand kon niet worden geopend.');
  } finally {
    if (token !== request) return;
    pending = null;
    pickButton.disabled = false;
    setStatus('');
  }
}

function backToLogo(): void {
  if (!viewer) return;
  request++;
  cancelPending();
  showError('');
  setStatus('');
  pickButton.disabled = false;
  viewer.showLogo();
  currentLabel.textContent = LOGO_NAME;
  resetButton.hidden = true;
}

try {
  viewer = new Viewer(canvas, viewerEl);
  viewer.showLogo();
} catch {
  canvas.hidden = true;
  fallback.hidden = false;
  setStatus('');
}

pickButton.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void openFile(file);
  fileInput.value = '';
});

resetButton.addEventListener('click', backToLogo);

viewerEl.addEventListener('dragover', (event) => {
  event.preventDefault();
  viewerEl.classList.add('is-dragging');
});

viewerEl.addEventListener('dragleave', () => viewerEl.classList.remove('is-dragging'));

viewerEl.addEventListener('drop', (event) => {
  event.preventDefault();
  viewerEl.classList.remove('is-dragging');
  const file = event.dataTransfer?.files[0];
  if (file) void openFile(file);
});

// Keep the browser from navigating away when a file misses the viewer.
for (const type of ['dragover', 'drop'] as const) {
  window.addEventListener(type, (event) => event.preventDefault());
}
