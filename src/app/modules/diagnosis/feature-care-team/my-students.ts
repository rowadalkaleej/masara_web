import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  PageHeader,
  PageQuery,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { CareTeamApi } from '../data-access/care-team.api';
import { MyStudent, Page } from '../data-access/models';
import { DxNamePipe, DxStudentStatusTag, pageOf } from '../ui/diagnosis-ui';

/**
 * "My students": the students whose care team the user is on, each opening the student's diagnosis page. A student is
 * here from the moment the user is added until they leave the team.
 */
@Component({
  selector: 'app-my-students',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    AppDatePipe,
    DxNamePipe,
    DxStudentStatusTag,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.myStudents.title' | transloco"
      [subtitle]="'diagnosis.myStudents.subtitle' | transloco"
    />
    @if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else {
      <app-data-table
        [name]="'diagnosis.myStudents.title' | transloco"
        [columns]="columns()"
        [items]="result()?.items ?? []"
        [totalCount]="result()?.totalCount ?? 0"
        [page]="query().page"
        [pageSize]="query().pageSize"
        [loading]="loading()"
        (pageChange)="turnTo($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('student') {
              <a [routerLink]="['/diagnosis/students', row.student.id]"
                ><bdi>{{ row.student | dxName }}</bdi></a
              >
            }
            @case ('studentNumber') {
              <span dir="ltr" class="mono">{{ row.student.studentNumber }}</span>
            }
            @case ('addedAt') {
              {{ row.addedAt | appDate }}
            }
            @case ('status') {
              <app-dx-student-status [status]="row.student.status" />
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'diagnosis.myStudents.empty' | transloco" />
      </app-data-table>
    }
  `,
})
export class MyStudents {
  private readonly api = inject(CareTeamApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly translations = translationChanges();

  // From the URL.
  readonly page = input<string>();
  readonly pageSize = input<string>();

  protected readonly query = computed(() =>
    pageOf({ page: this.page(), pageSize: this.pageSize() }),
  );
  protected readonly result = signal<Page<MyStudent> | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly again = new Subject<void>();

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.language.code();
    this.translations();
    const column = (field: string, key: string, width?: string): DataTableColumn => ({
      field,
      header: this.transloco.translate(`diagnosis.${key}`),
      width,
    });
    return [
      column('student', 'student.title'),
      column('studentNumber', 'student.number', '10rem'),
      column('addedAt', 'myStudents.addedAt', '12rem'),
      column('status', 'student.status', '8rem'),
    ];
  });

  constructor() {
    merge(toObservable(this.query), this.again)
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.failed.set(false);
          return this.api.myStudents(this.query()).pipe(
            catchError(() => {
              this.loading.set(false);
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        this.result.set(result);
      });
  }

  protected turnTo({ page, pageSize }: PageQuery): void {
    void this.router.navigate([], {
      queryParams: { page, pageSize },
      queryParamsHandling: 'merge',
    });
  }
}
