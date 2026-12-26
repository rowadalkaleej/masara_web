import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { PageQuery } from '@shared';
import { Observable, filter } from 'rxjs';
import { LiveConnection, LiveProblem } from './live-connection';
import { changesLists } from './live-events';
import { liveProblem } from './live-problem';
import { ConversationItem, EMPTY_PAGE, Page } from './models';
import { Reloads } from './reloads';

/**
 * A list of conversations, read by the page in the address and kept up to date. `load` is quiet when the person did not
 * ask for it. Construct in an injection context.
 */
export class ConversationPages {
  private readonly live = inject(LiveConnection);
  private readonly router = inject(Router);
  private readonly failedState = signal(false);
  private readonly resultState = signal<Page<ConversationItem> | null>(null);
  private readonly reloads: Reloads<Page<ConversationItem>>;

  readonly failed = this.failedState.asReadonly();
  /** Null until the first page is read. */
  readonly result = this.resultState.asReadonly();
  /** Why it may be out of date. */
  readonly problem: Signal<LiveProblem | null>;

  constructor(
    page: Signal<number>,
    load: (query: PageQuery, quiet: boolean) => Observable<Page<ConversationItem>>,
  ) {
    const destroyRef = inject(DestroyRef);
    this.reloads = new Reloads<Page<ConversationItem>>(
      {
        request: (quiet) => {
          if (!quiet) this.failedState.set(false);
          return load({ page: page(), pageSize: EMPTY_PAGE.pageSize }, quiet);
        },
        next: (result) => {
          this.failedState.set(false);
          this.resultState.set(result);
        },
        error: () => this.failedState.set(true),
      },
      destroyRef,
    );
    this.problem = liveProblem(this.reloads);
    toObservable(page)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reloads.now());
    this.live
      .events(destroyRef)
      .pipe(filter(changesLists))
      .subscribe(() => this.reloads.soon());
  }

  open(page: number): void {
    void this.router.navigate([], {
      queryParams: { page: page > 1 ? page : null },
      replaceUrl: true,
    });
  }

  retry(): void {
    this.reloads.now();
  }

  resume(): void {
    this.live.resume();
  }
}
