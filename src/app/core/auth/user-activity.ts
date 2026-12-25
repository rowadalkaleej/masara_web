import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';

const STORAGE_KEY = 'masara.lastActivity';
/** The other tabs are told at most this often. */
const TELL_EVERY_MS = 1_000;

/** What a person does. Not `scroll`: the app scrolls by itself, such as when a message arrives. */
const INPUT_EVENTS = ['keydown', 'pointerdown', 'wheel', 'touchstart', 'touchmove', 'input'];

/**
 * When the user last typed, clicked, touched or scrolled, in any tab of this browser. Requests do not count: many are
 * sent by the app itself.
 */
@Injectable({ providedIn: 'root' })
export class UserActivity {
  private readonly document = inject(DOCUMENT);
  private readonly happened = new Subject<void>();
  /** The user did something, here or in another tab. */
  readonly changes: Observable<void> = this.happened.asObservable();

  private own: number | null = null;
  private toldAt = 0;

  constructor() {
    const window = this.document.defaultView;
    const mark = () => this.mark();
    const otherTab = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) this.happened.next();
    };
    const options = { capture: true, passive: true };
    INPUT_EVENTS.forEach((name) => this.document.addEventListener(name, mark, options));
    window?.addEventListener('storage', otherTab);
    inject(DestroyRef).onDestroy(() => {
      INPUT_EVENTS.forEach((name) => this.document.removeEventListener(name, mark, options));
      window?.removeEventListener('storage', otherTab);
    });
  }

  /** The user is here now. */
  mark(): void {
    const now = Date.now();
    this.own = now;
    // Also when the clock was set back meanwhile.
    if (Math.abs(now - this.toldAt) >= TELL_EVERY_MS) {
      this.toldAt = now;
      try {
        localStorage.setItem(STORAGE_KEY, String(now));
      } catch {
        // Storage unavailable (private mode): each tab knows of itself only.
      }
    }
    this.happened.next();
  }

  /** Null when nothing is known, as after a reload without storage. */
  lastAt(): number | null {
    const known = [this.own, this.stored()].filter((at) => at !== null);
    return known.length ? Math.min(Math.max(...known), Date.now()) : null;
  }

  private stored(): number | null {
    try {
      const at = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(at) && at > 0 ? at : null;
    } catch {
      return null;
    }
  }
}
