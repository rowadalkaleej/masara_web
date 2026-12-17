import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, debounceTime, of, startWith, switchMap, tap } from 'rxjs';
import {
  DiagnosisListItem,
  DiagnosisNature,
  DiagnosisQuery,
  DiagnosisStatus,
  Page,
} from './models';
import { DiagnosisApi } from './diagnosis.api';

const EMPTY: Page<DiagnosisListItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/**
 * The diagnoses list query (frontend.md §4), kept in the URL (`?search=&categoryId=&status=&nature=&sort=&page=`)
 * so a link from the category panel opens the list filtered. Provided by the list page.
 */
@Injectable()
export class DiagnosesStore {
  private readonly api = inject(DiagnosisApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly query = signal<DiagnosisQuery>(this.fromUrl());
  readonly loading = signal(false);

  constructor() {
    // Keeps the URL in step without adding history entries.
    effect(() => {
      const q = this.query();
      untracked(
        () =>
          void this.router.navigate([], {
            relativeTo: this.route,
            replaceUrl: true,
            queryParams: {
              search: q.search?.trim() || null,
              categoryId: q.categoryId || null,
              status: q.status || null,
              nature: q.nature || null,
              sort: q.sort || null,
              page: q.page > 1 ? q.page : null,
            },
          }),
      );
    });
  }

  private fromUrl(): DiagnosisQuery {
    const p = this.route.snapshot.queryParamMap;
    return {
      search: p.get('search') ?? '',
      categoryId: p.get('categoryId'),
      status: (p.get('status') as DiagnosisStatus | null) ?? null,
      nature: (p.get('nature') as DiagnosisNature | null) ?? null,
      sort: p.get('sort'),
      page: Math.max(1, Number(p.get('page')) || 1),
      pageSize: 20,
    };
  }

  /** Changes filters and goes back to page 1 (unless the page itself is what changes). */
  patch(change: Partial<DiagnosisQuery>): void {
    this.query.update((q) => ({ ...q, page: 1, ...change }));
  }

  refresh(): void {
    this.query.update((q) => ({ ...q }));
  }

  readonly page = toSignal(
    toObservable(this.query).pipe(
      debounceTime(250),
      tap(() => this.loading.set(true)),
      switchMap((q) =>
        this.api.diagnoses({ ...q, search: q.search?.trim() }).pipe(catchError(() => of(EMPTY))),
      ),
      tap(() => this.loading.set(false)),
      startWith(EMPTY),
    ),
    { initialValue: EMPTY },
  );
}
