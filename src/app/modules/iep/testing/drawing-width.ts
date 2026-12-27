import { vi } from 'vitest';

/** The width of every drawing that follows its place: jsdom lays nothing out, and has no `ResizeObserver`. */
export function drawnAt(width: number): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly tell: (entries: { contentRect: { width: number } }[]) => void) {}
      observe() {
        this.tell([{ contentRect: { width } }]);
      }
      disconnect() {
        /* There is nothing to stop. */
      }
    },
  );
}
