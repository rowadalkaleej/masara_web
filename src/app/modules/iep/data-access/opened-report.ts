import { Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ApiError, NavBadgesService } from '@core';
import { EMPTY, Subject, catchError, filter, merge, switchMap } from 'rxjs';
import { GuardianReport } from './report-models';
import { ReportsApi } from './reports.api';

/**
 * The report at the address of a page, for a guardian. Opening it takes it off what is new. The address of an older version changes to
 * that of the newest one, without a step in Back. Call it in an injection context.
 *
 * @param pageOf The address of the page for a report.
 */
export function openedReport(
  studentId: Signal<string>,
  reportId: Signal<string>,
  pageOf: (reportId: string) => string[],
) {
  const api = inject(ReportsApi);
  const badges = inject(NavBadgesService);
  const router = inject(Router);

  const report = signal<GuardianReport | null>(null);
  const notFound = signal(false);
  const failed = signal(false);
  const again = new Subject<void>();
  const address = computed(() => ({ student: studentId(), report: reportId() }));

  merge(
    // The newest version is here already when the address changes to it.
    toObservable(address).pipe(filter((now) => now.report !== report()?.id)),
    again,
  )
    .pipe(
      switchMap(() => {
        const now = address();
        report.set(null);
        notFound.set(false);
        failed.set(false);
        return api.open(now.student, now.report).pipe(
          catchError((e: ApiError) => {
            (e.status === 404 ? notFound : failed).set(true);
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(),
    )
    .subscribe((opened) => {
      report.set(opened);
      badges.refresh(true);
      if (opened.id !== reportId()) {
        void router.navigate(pageOf(opened.id), { replaceUrl: true });
      }
    });

  return {
    report: report.asReadonly(),
    notFound: notFound.asReadonly(),
    failed: failed.asReadonly(),
    retry: () => again.next(),
  };
}
