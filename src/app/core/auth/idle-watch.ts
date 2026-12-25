import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { isApiError } from '../http/api-error';
import { AuthService, RefreshDroppedError } from './auth.service';
import { UserActivity } from './user-activity';

/** The user is warned this long before the end. Shorter than the shortest idle limit, which is 5 minutes. */
const WARN_BEFORE_MS = 2 * 60_000;
/** After a refresh that nobody answered. */
const TRY_AGAIN_MS = 5_000;

/**
 * Signs an idle user out. The API keeps the limit and counts it from the activity that refreshes tell it. This
 * refreshes shortly before the limit, so that somebody who works is never refused, and to learn of a changed setting.
 * If the limit is still near then, the user is warned. At the limit it refreshes once more, and the API's refusal ends
 * the session: it alone knows of every tab.
 */
@Injectable({ providedIn: 'root' })
export class IdleWatch {
  private readonly auth = inject(AuthService);
  private readonly activity = inject(UserActivity);

  private readonly warned = signal<number | null>(null);
  /** When the user will be signed out, while they are to be warned of it. */
  readonly warning = this.warned.asReadonly();

  private timer: ReturnType<typeof setTimeout> | undefined;
  private refreshing = false;

  constructor() {
    effect(() => {
      this.auth.sessionEnd();
      untracked(() => this.check());
    });
    const activity = this.activity.changes.subscribe(() => {
      if (untracked(this.warned) !== null) this.check();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      activity.unsubscribe();
    });
  }

  /** The answer to the warning. */
  stay(): void {
    this.activity.mark();
  }

  private check(): void {
    clearTimeout(this.timer);
    const end = untracked(this.auth.sessionEnd);
    if (!end) {
      this.warned.set(null);
      return;
    }
    const left = end.at - Date.now();
    if (left <= 0) {
      this.refresh();
      return;
    }
    if (!end.activityExtends) {
      this.warned.set(null);
      this.checkIn(left);
      return;
    }
    if (left > WARN_BEFORE_MS) {
      this.warned.set(null);
      this.checkIn(left - WARN_BEFORE_MS);
      return;
    }
    const lastAt = this.activity.lastAt();
    const isActive = lastAt !== null && lastAt > (end.toldActivityAt ?? 0);
    const isCurrent = end.learnedAt >= end.at - WARN_BEFORE_MS;
    if (isActive || !isCurrent) {
      this.refresh();
      return;
    }
    this.warned.set(end.at);
    this.checkIn(left);
  }

  private checkIn(ms: number): void {
    this.timer = setTimeout(() => this.check(), ms);
  }

  /** The new `sessionEnd` that comes with it is checked by the effect. */
  private refresh(): void {
    if (this.refreshing) return;
    this.refreshing = true;
    this.auth.refresh().subscribe({
      next: () => (this.refreshing = false),
      error: (failure: unknown) => {
        this.refreshing = false;
        if (failure instanceof RefreshDroppedError) return;
        const end = untracked(this.auth.sessionEnd);
        const isRefused = isApiError(failure) && failure.status === 401;
        if (isRefused || !end || end.at <= Date.now()) {
          this.auth.endSession();
        } else {
          this.checkIn(Math.min(TRY_AGAIN_MS, end.at - Date.now()));
        }
      },
    });
  }
}
