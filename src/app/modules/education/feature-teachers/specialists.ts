import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { Params, Router } from '@angular/router';
import { AuthService, BranchContextService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Tag,
  localName,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, debounceTime, firstValueFrom, map, of, skip, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { Page, SpecialistItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import {
  SpecialistDialog,
  SpecialistDialogData,
  SpecialistDialogResult,
} from './specialist-dialog';
import { EDUCATION_ABOVE } from '../ui/pages-above';

const EMPTY: Page<SpecialistItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/** Specialists of the active branch and their professional specializations, which the care team is matched by. */
@Component({
  selector: 'app-specialists-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    Tag,
    LocalNamePipe,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.specialists.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('education.noBranch' | transloco)"
      [above]="above"
    />
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search() ?? ''"
          (ngModelChange)="turnTo({ search: $event || null, page: null })"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'education.teachers.search' | transloco"
        />
      </mat-form-field>
    </div>
    @if (failed()) {
      <app-load-failed (retry)="reload()" />
    } @else {
      <app-data-table
        [name]="'education.specialists.title' | transloco"
        dataKey="userId"
        [columns]="columns()"
        [items]="result().items"
        [totalCount]="result().totalCount"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="loading()"
        (pageChange)="turnTo({ page: $event.page, pageSize: $event.pageSize })"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              <bdi>{{ personName(row) }}</bdi>
            }
            @case ('employeeCode') {
              <span dir="ltr" class="mono">{{ row.employeeCode ?? '—' }}</span>
            }
            @case ('specializations') {
              <span class="chips">
                @for (s of row.specializations; track s.id) {
                  <app-tag tone="neutral"
                    ><bdi>{{ s | localName }}</bdi
                    >&ngsp;
                    @if (!s.isActive) {
                      · {{ 'status.inactive' | transloco }}
                    }
                  </app-tag>
                } @empty {
                  <app-tag tone="waiting">{{
                    'education.specialists.noSpecialization' | transloco
                  }}</app-tag>
                }
              </span>
            }
            @case ('actions') {
              <button
                matIconButton
                type="button"
                [attr.aria-label]="
                  'education.specialists.editNamed' | transloco: { name: personName(row) }
                "
                (click)="edit(row)"
              >
                <mat-icon svgIcon="edit" />
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'education.specialists.empty' | transloco" />
      </app-data-table>
    }
  `,
  styles: `
    .chips {
      display: inline-flex;
      gap: 4px;
      flex-wrap: wrap;
    }
  `,
})
export class SpecialistsList {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly translations = translationChanges();

  // From the URL.
  readonly search = input<string>();
  readonly page = input<string>();
  readonly pageSize = input<string>();
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly branch = this.context.activeBranch;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.teachersManage));
  protected readonly paging = computed<PageQuery>(() => ({
    page: Math.max(1, Number(this.page()) || 1),
    pageSize: Number(this.pageSize()) || 20,
  }));
  private readonly reloads = signal(0);
  private readonly request = computed(() => ({
    branchId: this.context.activeBranchId(),
    search: (this.search() ?? '').trim(),
    paging: this.paging(),
    reloads: this.reloads(),
  }));

  private readonly answer = toSignal(
    toObservable(this.request).pipe(
      debounceTime(250),
      switchMap((request) => {
        const { branchId, search, paging } = request;
        if (!branchId) return of({ request, page: EMPTY, failed: false });
        return this.api
          .specialists(branchId, { search, page: paging.page, pageSize: paging.pageSize })
          .pipe(
            map((page) => ({ request, page, failed: false })),
            catchError(() => of({ request, page: EMPTY, failed: true })),
          );
      }),
    ),
  );

  protected readonly loading = computed(() => this.answer()?.request !== this.request());
  protected readonly failed = computed(() => !this.loading() && !!this.answer()?.failed);
  /** The last page read, kept while it is read again, but never under the name of another branch. */
  protected readonly result = computed(() => {
    const answer = this.answer();
    return answer?.request.branchId === this.context.activeBranchId() ? answer!.page : EMPTY;
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'employeeCode', header: t('profile.employeeCode'), width: '9rem' },
      { field: 'specializations', header: t('education.fields.specializations') },
      ...(this.canManage()
        ? [{ field: 'actions', header: t('common.actions'), width: '5rem', numeric: true }]
        : []),
    ];
  });

  constructor() {
    // Another branch starts at its first page.
    toObservable(this.context.activeBranchId)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.turnTo({ page: null }));
  }

  protected turnTo(queryParams: Params): void {
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected reload(): void {
    this.reloads.update((n) => n + 1);
  }

  protected async edit(specialist: SpecialistItem): Promise<void> {
    const branchId = this.context.activeBranchId();
    if (!branchId) return;
    const ref = this.dialog.open<SpecialistDialog, SpecialistDialogData, SpecialistDialogResult>(
      SpecialistDialog,
      {
        data: { branchId, specialist, name: this.personName(specialist) },
        width: '32rem',
        maxWidth: 'calc(100vw - 32px)',
      },
    );
    const result = await firstValueFrom(ref.afterClosed());
    if (!result) return;
    if (result === 'saved') this.notifications.success('education.specialists.saved');
    else this.notifications.error('education.errors.specialists.not_found');
    this.reload();
  }

  protected personName(row: SpecialistItem): string {
    return localName(this.language.code(), row.fullName, row.fullNameEn || row.fullName);
  }
}
