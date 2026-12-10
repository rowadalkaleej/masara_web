import { Injectable, signal } from '@angular/core';

/**
 * Counts shown next to menu items (role dashboards W5): work waiting behind a page, keyed by the item's route. The
 * home page fills them from what it loads, so the menu needs no requests of its own; a missing or zero count shows
 * nothing.
 */
@Injectable({ providedIn: 'root' })
export class NavBadgesService {
  private readonly state = signal<ReadonlyMap<string, number>>(new Map());

  readonly counts = this.state.asReadonly();

  /** Replaces every count. */
  set(counts: Record<string, number>): void {
    this.state.set(new Map(Object.entries(counts).filter(([, n]) => n > 0)));
  }

  clear(): void {
    this.state.set(new Map());
  }
}
