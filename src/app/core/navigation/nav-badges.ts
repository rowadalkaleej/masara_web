import { Injectable, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';

/** Loads the menu counts, keyed by route (registered by the Home module, which knows where they come from). */
export type NavBadgesLoader = () => Observable<Record<string, number>>;

/**
 * Counts shown next to menu items (role dashboards W5): work waiting behind a page, keyed by the item's route. The
 * home page fills them from what it loads; outside the home page they are refreshed on navigation, at most once a
 * minute (review 2026-12-11, finding 6). They are cleared at sign-out, and when another branch or portal opens. A missing or zero count shows nothing.
 */
@Injectable({ providedIn: 'root' })
export class NavBadgesService {
  /** How long counts stay fresh before a navigation reloads them. */
  static readonly maxAgeMs = 60_000;

  private readonly state = signal<ReadonlyMap<string, number>>(new Map());
  private loader: NavBadgesLoader | null = null;
  private loadedAt = 0;
  private running: Subscription | null = null;

  readonly counts = this.state.asReadonly();

  /** Sets how counts are loaded; the Home module calls this once at start-up. */
  register(loader: NavBadgesLoader): void {
    this.loader = loader;
  }

  /** Replaces every count. */
  set(counts: Record<string, number>, at = Date.now()): void {
    this.state.set(new Map(Object.entries(counts).filter(([, n]) => n > 0)));
    this.loadedAt = at;
  }

  /** Loads the counts again when they are older than {@link NavBadgesService.maxAgeMs} (or always with `force`, also while they are loading). */
  refresh(force = false, now = Date.now()): void {
    // What is on its way can be from before the change that this is asked for.
    if (force) this.running?.unsubscribe();
    // A loader that answers at once has already closed its subscription here.
    const busy = this.running !== null && !this.running.closed;
    if (!this.loader || busy || (!force && now - this.loadedAt < NavBadgesService.maxAgeMs)) {
      return;
    }
    this.loadedAt = now;
    this.running = this.loader().subscribe({ next: (counts) => this.set(counts, now) });
  }

  /** Forgets every count, so that those of one user, branch or portal are never shown in another. */
  clear(): void {
    this.running?.unsubscribe();
    this.running = null;
    this.loadedAt = 0;
    this.state.set(new Map());
  }
}
