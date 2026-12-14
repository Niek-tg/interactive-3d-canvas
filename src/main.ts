import './style.css';
import { Viewer } from './viewer';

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

const LOGO_NAME = 'Alliander-logo';
const viewer = new Viewer(canvas, viewerEl);
viewer.showLogo();

function setStatus(text: string, busy = false): void {
  status.textContent = text;
  viewerEl.setAttribute('aria-busy', String(busy));
}

function showError(message: string): void {
  errorBox.textContent = message;
}

async function openFile(file: File): Promise<void> {
  showError('');
  setStatus('Bestand laden…', true);
  pickButton.disabled = true;

  try {
    await viewer.loadFile(file);
    currentLabel.textContent = file.name;
    resetButton.hidden = false;
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Dit bestand kon niet worden geopend.');
  } finally {
    pickButton.disabled = false;
    setStatus('');
  }
}

function backToLogo(): void {
  showError('');
  setStatus('');
  viewer.showLogo();
  currentLabel.textContent = LOGO_NAME;
  resetButton.hidden = true;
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
