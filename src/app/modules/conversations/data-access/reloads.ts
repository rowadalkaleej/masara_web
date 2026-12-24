import { DestroyRef, signal } from '@angular/core';
import { ApiError } from '@core';
import { Observable, Subscription, timeout } from 'rxjs';

/** From the first change of a burst to the one reload for all of it. */
const BURST_MS = 300;
const QUIET_TIMEOUT_MS = 30_000;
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
 */
export class Reloads<T> {
  private readonly behindState = signal(false);
  /** A quiet reload failed, so the screen may be out of date until one succeeds. */
  readonly behind = this.behindState.asReadonly();

  private running: Subscription | null = null;
  private again = false;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly options: ReloadsOptions<T>,
    destroyRef: DestroyRef,
  ) {
    destroyRef.onDestroy(() => this.stop());
  }

  now(): void {
    this.start(false);
  }

  soon(): void {
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      if (this.running) this.again = true;
      else this.start(true);
    }, BURST_MS);
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.again = false;
    this.running?.unsubscribe();
    this.running = null;
  }

  private start(quiet: boolean): void {
    this.stop();
    const request = this.options.request(quiet);
    const running = new Subscription();
    this.running = running;
    running.add(
      (quiet ? request.pipe(timeout(QUIET_TIMEOUT_MS)) : request).subscribe({
        next: (value) => {
          this.failures = 0;
          this.behindState.set(false);
          this.options.next(value);
        },
        error: (error: ApiError) => {
          if (this.running !== running) return;
          this.running = null;
          if (quiet && !isRefusal(error)) {
            this.retry();
            return;
          }
          this.options.error(error);
          if (this.again && !isRefusal(error)) this.start(true);
        },
        complete: () => {
          if (this.running !== running) return;
          this.running = null;
          if (this.again) this.start(true);
        },
      }),
    );
  }

  private retry(): void {
    this.behindState.set(true);
    const wait = Math.min(FIRST_RETRY_MS * 2 ** this.failures++, LONGEST_RETRY_MS);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.start(true);
    }, wait);
  }
}

/** The API answered and will not answer otherwise. A timeout has no status. */
function isRefusal({ status }: Partial<ApiError>): boolean {
  return !!status && status < 500 && status !== 408 && status !== 429;
}
