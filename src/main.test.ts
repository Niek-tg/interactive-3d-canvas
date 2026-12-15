import { beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  showLogo: vi.fn(),
  loads: [] as { file: File; signal?: AbortSignal; resolve: () => void; reject: (error: unknown) => void }[],
}));

vi.mock('./viewer', () => ({
  Viewer: class {
    showLogo(): void {
      state.showLogo();
    }

    loadFile(file: File, signal?: AbortSignal): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        state.loads.push({ file, signal, resolve, reject });
      });
    }
  },
}));

let input: HTMLInputElement;
let pick: HTMLButtonElement;
let reset: HTMLButtonElement;
let label: HTMLElement;
let errorBox: HTMLElement;
let status: HTMLElement;

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function chooseFile(name: string): void {
  const file = new File(['x'], name);
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
}

beforeAll(async () => {
  document.body.innerHTML = `
    <div id="viewer">
      <canvas id="scene"></canvas>
      <p id="fallback" hidden></p>
      <p id="current">Logo (reconstructie)</p>
    </div>
    <input id="file" type="file" hidden />
    <button id="pick" type="button">Bestand kiezen</button>
    <button id="reset" type="button" hidden>Terug naar logo</button>
    <p id="status" hidden></p>
    <p id="error" hidden></p>
  `;

  input = document.querySelector<HTMLInputElement>('#file')!;
  pick = document.querySelector<HTMLButtonElement>('#pick')!;
  reset = document.querySelector<HTMLButtonElement>('#reset')!;
  label = document.querySelector<HTMLElement>('#current')!;
  errorBox = document.querySelector<HTMLElement>('#error')!;
  status = document.querySelector<HTMLElement>('#status')!;

  await import('./main');
  await flush();
});

describe('openFile', () => {
  it('shows a loaded file and re-enables the picker', async () => {
    chooseFile('eerste.stl');
    expect(pick.disabled).toBe(true);
    expect(status.hidden).toBe(false);

    state.loads[0].resolve();
    await flush();

    expect(label.textContent).toBe('eerste.stl');
    expect(pick.disabled).toBe(false);
    expect(reset.hidden).toBe(false);
    expect(status.hidden).toBe(true);
  });

  it('keeps the current model and re-enables the picker when loading fails', async () => {
    chooseFile('kapot.stl');
    state.loads[1].reject(new Error('Dit STL-bestand bevat geen leesbare driehoeken.'));
    await flush();

    expect(errorBox.textContent).toMatch(/geen leesbare driehoeken/);
    expect(errorBox.hidden).toBe(false);
    expect(label.textContent).toBe('eerste.stl');
    expect(pick.disabled).toBe(false);
  });

  it('restores the picker when resetting an in-flight load and ignores the stale result', async () => {
    const logoCalls = state.showLogo.mock.calls.length;

    chooseFile('tweede.stl');
    expect(pick.disabled).toBe(true);
    expect(state.loads[2].signal?.aborted).toBe(false);

    reset.click();
    expect(pick.disabled).toBe(false);
    expect(label.textContent).toBe('Logo (reconstructie)');
    expect(reset.hidden).toBe(true);
    expect(status.hidden).toBe(true);
    expect(state.loads[2].signal?.aborted).toBe(true);
    expect(state.showLogo.mock.calls.length).toBe(logoCalls + 1);

    // The cancelled load finishing late must not touch the UI.
    state.loads[2].resolve();
    await flush();
    expect(label.textContent).toBe('Logo (reconstructie)');
    expect(pick.disabled).toBe(false);
    expect(reset.hidden).toBe(true);

    // A fresh upload after the reset still works.
    chooseFile('derde.stl');
    expect(pick.disabled).toBe(true);
    state.loads[3].resolve();
    await flush();
    expect(label.textContent).toBe('derde.stl');
    expect(pick.disabled).toBe(false);
    expect(reset.hidden).toBe(false);
  });

  it('cancels the previous load when a new upload starts', async () => {
    chooseFile('vierde.stl');
    chooseFile('vijfde.stl');

    expect(state.loads[4].signal?.aborted).toBe(true);
    expect(state.loads[5].signal?.aborted).toBe(false);

    state.loads[5].resolve();
    await flush();
    expect(label.textContent).toBe('vijfde.stl');
    expect(pick.disabled).toBe(false);
  });
});
