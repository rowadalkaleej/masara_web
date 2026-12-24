import { DestroyRef, signal } from '@angular/core';
import { ApiError } from '@core';
import { Observable, Subscription, timeout } from 'rxjs';

/** From the first change of a burst to the one reload for all of it. */
const BURST_MS = 300;
const TIMEOUT_MS = 30_000;
/** Also the least time between a failure and the next try, whatever is told meanwhile. */
const FIRST_RETRY_MS = 2_000;
const LONGEST_RETRY_MS = 30_000;

export interface ReloadsOptions<T> {
  /** Reads what the screen shows, as it is asked for now. A quiet request raises no toast. */
  request: (quiet: boolean) => Observable<T>;
  next: (value: T) => void;
  /** A refusal, or any failure of what the person asked for. */
  error: (error: ApiError) => void;
}

/**
 * Reads what a screen shows: `now()` because the person asked, `soon()` because the live connection told of a change.
 * One request at a time, and the answer is never older than the last change: a change during a request is followed by
 * another request, so that many changes cannot keep a slow one from being answered.
 * A quiet request that failed is tried again until it succeeds; one the person asked for only when it took the place of
 * a quiet one.
 */
export class Reloads<T> {
  private readonly behindState = signal(false);
  /** A reload failed that is tried again, so the screen may be out of date until one succeeds. */
  readonly behind = this.behindState.asReadonly();

  private running: { request: Subscription; quiet: boolean } | null = null;
  /** A change was told while the request runs. */
  private again = false;
  /** The request of the person replaced a reload that was still to come or to be answered. */
  private owed = false;
  private failures = 0;
  /** By `performance.now()`, which does not follow a clock that is set back. */
  private failedAt = -Infinity;
  private burstTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly options: ReloadsOptions<T>,
    private readonly destroyRef: DestroyRef,
  ) {
    destroyRef.onDestroy(() => this.stop());
  }

  get isRunning(): boolean {
    return !!this.running;
  }

  now(): void {
    const owed =
      this.owed || this.again || !!this.running?.quiet || !!this.burstTimer || !!this.retryTimer;
    this.start(false, owed);
  }

  soon(): void {
    if (this.destroyRef.destroyed) return;
    this.burstTimer ??= setTimeout(() => {
      this.burstTimer = undefined;
      if (this.running) this.again = true;
      else this.startAfter(this.failedAt + FIRST_RETRY_MS - performance.now());
    }, BURST_MS);
  }

  private stop(): void {
    clearTimeout(this.burstTimer);
    clearTimeout(this.retryTimer);
    this.burstTimer = this.retryTimer = undefined;
    this.again = this.owed = false;
    this.running?.request.unsubscribe();
    this.running = null;
  }

  private start(quiet: boolean, owed = false): void {
    this.stop();
    if (this.destroyRef.destroyed) return;
    this.owed = owed;
    const response = this.options.request(quiet).pipe(timeout(TIMEOUT_MS));
    const running = { request: new Subscription(), quiet };
    this.running = running;
    running.request.add(
      response.subscribe({
        next: (value) => {
          this.failures = 0;
          this.failedAt = -Infinity;
          this.owed = false;
          this.behindState.set(false);
          this.options.next(value);
        },
        error: (error: ApiError) => {
          if (this.running !== running) return;
          this.running = null;
          if (isRefusal(error)) {
            this.owed = false;
            this.behindState.set(false);
            this.options.error(error);
            return;
          }
          this.failedAt = performance.now();
          if (!quiet) this.options.error(error);
          if (quiet || this.again || this.owed) this.retry();
        },
        complete: () => {
          if (this.running !== running) return;
          this.running = null;
          if (this.again) this.start(true);
        },
      }),
    );
  }

  /** Each wait is longer than the one before, except for a change that was told meanwhile. */
  private retry(): void {
    if (this.destroyRef.destroyed) return;
    this.behindState.set(true);
    const wait = Math.min(FIRST_RETRY_MS * 2 ** this.failures++, LONGEST_RETRY_MS);
    this.startAfter(this.again ? FIRST_RETRY_MS : wait);
  }

  /** In place of the retry that waits, if any. */
  private startAfter(wait: number): void {
    clearTimeout(this.retryTimer);
    if (wait <= 0) this.start(true);
    else this.retryTimer = setTimeout(() => this.start(true), wait);
  }
}

/** The API answered and will not answer otherwise. A timeout has no status. */
function isRefusal({ status }: Partial<ApiError>): boolean {
  return !!status && status < 500 && status !== 408 && status !== 429;
}
