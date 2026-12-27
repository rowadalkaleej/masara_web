import { computed, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, map, of, switchMap } from 'rxjs';
import { Page } from './models';

const PAGE_SIZE = 20;

/** A list that grows by a page at a time. It reads the first one at once. Create it in an injection context. */
export class PagesShown<T> {
  /** Null before the first page is there. */
  readonly items = signal<readonly T[] | null>(null);
  readonly failed = signal(false);
  private readonly total = signal(0);
  readonly hasMore = computed(() => (this.items()?.length ?? 0) < this.total());
  /** The last page asked for. */
  private wanted = 1;
  private readonly read = new Subject<number>();

  /**
   * @param keyOf What came or went since moves the others between the pages, so one can come twice. Without it nothing tells two
   * apart, and both stay.
   */
  constructor(
    load: (page: number, pageSize: number) => Observable<Page<T>>,
    keyOf?: (item: T) => string,
  ) {
    this.read
      .pipe(
        switchMap((page) => {
          this.wanted = page;
          this.failed.set(false);
          return load(page, PAGE_SIZE).pipe(
            map((answer) => ({ page, answer })),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((read) => {
        this.failed.set(!read);
        if (!read) return;
        const { page, answer } = read;
        this.total.set(answer.totalCount);
        this.items.update((shown) => {
          if (page === 1 || !shown) return answer.items;
          if (!keyOf) return [...shown, ...answer.items];
          const known = new Set(shown.map(keyOf));
          return [...shown, ...answer.items.filter((item) => !known.has(keyOf(item)))];
        });
      });
    this.first();
  }

  first(): void {
    this.read.next(1);
  }

  more(): void {
    this.read.next(this.wanted + 1);
  }

  retry(): void {
    this.read.next(this.wanted);
  }
}
