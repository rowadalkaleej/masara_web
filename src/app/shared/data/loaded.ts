import { Signal, computed, effect, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';

/** What a screen shows of something read from the API: the whole of it, or a part that `Loaded.map` takes from it. */
export interface LoadedView<T> {
  /** The last value read, kept while it is read again; null before the first and, unless it `keepsLast`, after a failure. */
  readonly value: Signal<T | null>;
  readonly loading: Signal<boolean>;
  readonly failed: Signal<boolean>;
  /** Not asked for yet, because it depends on something that is still to be chosen. */
  readonly waiting: Signal<boolean>;
  reload(): void;
}

/**
 * Something read from the API that can be read again: its value, or that reading it failed, so that a failure never looks
 * like an empty list. Only the last request counts, and none does once the component is gone. Create it in an injection
 * context; the first `reload()` starts it.
 */
export class Loaded<T> implements LoadedView<T> {
  private readonly requests = new Subject<Observable<T> | null>();
  readonly value = signal<T | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly waiting = signal(false);

  /** @param keepsLast After a failure the last value stays, beside `failed`: for a screen that shows both. */
  constructor(
    private readonly read: () => Observable<T> | null,
    next?: (value: T) => void,
    keepsLast = false,
  ) {
    this.requests
      .pipe(
        switchMap((request) =>
          (request ?? EMPTY).pipe(
            map((value) => ({ value })),
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((answer) => {
        this.loading.set(false);
        this.failed.set(!answer);
        if (answer) this.value.set(answer.value);
        else if (!keepsLast) this.value.set(null);
        if (answer) next?.(answer.value);
      });
  }

  /** Read at once. */
  static now<T>(read: () => Observable<T>): Loaded<T> {
    const loaded = new Loaded(read);
    loaded.reload();
    return loaded;
  }

  /**
   * Read when the component is first drawn, and again whenever a signal that `read` uses changes; the old value goes away
   * then, as it answers another question. `read` gives null while something that it needs is not chosen.
   *
   * @param about What the value is about, such as the id of a student: while it stays the same, the old value stays until the new one comes.
   * @param keepsLast After a failure too, beside `failed`.
   */
  static following<T>(
    read: () => Observable<T> | null,
    about?: () => unknown,
    keepsLast = false,
  ): Loaded<T> {
    const loaded = new Loaded(read, undefined, keepsLast);
    let last: unknown;
    effect(() => {
      const request = read();
      const now = about?.();
      untracked(() => {
        if (!about || now !== last || !request) loaded.value.set(null);
        last = now;
        loaded.ask(request);
      });
    });
    return loaded;
  }

  /**
   * A page of a list, for `DataTable`: read when the component is first drawn, and again once the signals that `read` uses (search, filters,
   * page) have been still for `wait` ms. The old rows stay until the new ones come. `read` gives null while there is nothing to list, as
   * without a branch.
   */
  static paged<T>(read: () => Observable<T> | null, wait = 250): Loaded<T> {
    const loaded = new Loaded(read);
    const asked = toObservable(computed(read));
    (wait ? asked.pipe(debounceTime(wait)) : asked)
      .pipe(takeUntilDestroyed())
      .subscribe((request) => {
        if (!request) loaded.value.set(null);
        loaded.ask(request);
      });
    return loaded;
  }

  reload(): void {
    this.ask(this.read());
  }

  /** The same reading, showing a part of the value. */
  map<R>(part: (value: T) => R): LoadedView<R> {
    const { loading, failed, waiting } = this;
    const value = computed(() => {
      const all = this.value();
      return all === null ? null : part(all);
    });
    return { value, loading, failed, waiting, reload: () => this.reload() };
  }

  private ask(request: Observable<T> | null): void {
    this.waiting.set(!request);
    this.loading.set(!!request);
    this.failed.set(false);
    this.requests.next(request);
  }
}
