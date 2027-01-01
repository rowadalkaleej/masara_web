import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BranchContextService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  localName,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { StaffWithoutSpecialization } from '../data-access/models';
import { EDUCATION_ABOVE } from '../ui/pages-above';

/** The teachers and specialists of the active branch with no specialization set. Each opens where it is set. */
@Component({
  selector: 'app-staff-without-specialization',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    LocalNamePipe,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.withoutSpecialization.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    />
    @if (failed()) {
      <app-load-failed (retry)="reload()" />
    } @else {
      <app-data-table
        [name]="'education.withoutSpecialization.title' | transloco"
        dataKey="userId"
        [columns]="columns()"
        [items]="staff()"
        [totalCount]="staff().length"
        [paginated]="false"
        [loading]="loading()"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              @if (row.isSpecialist) {
                <a
                  routerLink="/education/specialists"
                  [queryParams]="{ search: row.employeeCode || row.fullName }"
                  ><bdi>{{ personName(row) }}</bdi></a
                >
              } @else {
                <a [routerLink]="['/education/teachers', row.userId]"
                  ><bdi>{{ personName(row) }}</bdi></a
                >
              }
            }
            @case ('role') {
              {{
                'education.withoutSpecialization.' + (row.isSpecialist ? 'specialist' : 'teacher')
                  | transloco
              }}
            }
            @case ('employeeCode') {
              <span dir="ltr" class="mono">{{ row.employeeCode ?? '—' }}</span>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'education.withoutSpecialization.empty' | transloco" />
      </app-data-table>
    }
  `,
})
export class StaffWithoutSpecializationList {
  private readonly api = inject(EducationApi);
  private readonly context = inject(BranchContextService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly above = [EDUCATION_ABOVE];
  private readonly translations = translationChanges();

  protected readonly branch = this.context.activeBranch;
  private readonly reloads = signal(0);
  private readonly request = computed(() => ({
    branchId: this.context.activeBranchId(),
    reloads: this.reloads(),
  }));
  private readonly answer = toSignal(
    toObservable(this.request).pipe(
      switchMap((request) =>
        (request.branchId
          ? this.api.staffWithoutSpecialization(request.branchId)
          : of<StaffWithoutSpecialization[]>([])
        ).pipe(
          map((staff) => ({ request, staff, failed: false })),
          catchError(() => of({ request, staff: [], failed: true })),
        ),
      ),
    ),
  );

  protected readonly loading = computed(() => this.answer()?.request !== this.request());
  protected readonly failed = computed(() => !this.loading() && !!this.answer()?.failed);
  /** Never under the name of another branch. */
  protected readonly staff = computed(() => (this.loading() ? [] : (this.answer()?.staff ?? [])));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'role', header: t('education.withoutSpecialization.role') },
      { field: 'employeeCode', header: t('profile.employeeCode') },
    ];
  });

  protected reload(): void {
    this.reloads.update((n) => n + 1);
  }

  protected personName(row: StaffWithoutSpecialization): string {
    return localName(this.language.code(), row.fullName, row.fullNameEn || row.fullName);
  }
}
