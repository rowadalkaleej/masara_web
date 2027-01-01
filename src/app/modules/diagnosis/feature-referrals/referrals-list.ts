import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { BranchContextService, LanguageService, SpecialEducationScopeService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, of, switchMap, tap } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { Page, REFERRAL_STATES, Referral } from '../data-access/models';
import {
  DxNamePipe,
  ReferralListParams,
  ReferralStateTag,
  referralQuery,
} from '../ui/diagnosis-ui';

const NO_REFERRALS: Page<Referral> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/**
 * Referrals: the sender's own ("My referrals", `mine` in the route data) or, for a Supervisor, those of their
 * branches, the Submitted ones first in view. The filters live in the URL, so Back returns to the same list.
 */
@Component({
  selector: 'app-referrals-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    ReferralStateTag,
    MatFormField,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="texts() + '.title' | transloco"
      [subtitle]="texts() + '.subtitle' | transloco"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.referrals.fields.state' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [value]="query().state ?? 'all'"
            (valueChange)="go({ state: $event, page: undefined })"
            [aria-label]="'diagnosis.referrals.fields.state' | transloco"
          >
            <mat-option value="all">{{ 'diagnosis.referrals.allStates' | transloco }}</mat-option>
            @for (s of states; track s) {
              <mat-option [value]="s">{{
                'diagnosis.referrals.states.' + s | transloco
              }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      @if (byBranch()) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'diagnosis.referrals.fields.branch' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [value]="query().branchId ?? ''"
              (valueChange)="go({ branchId: $event || undefined, page: undefined })"
              [aria-label]="'diagnosis.referrals.fields.branch' | transloco"
            >
              <mat-option value="">{{ 'diagnosis.referrals.allBranches' | transloco }}</mat-option>
              @for (b of branches(); track b.id) {
                <mat-option [value]="b.id"
                  ><bdi>{{ b | localName }}</bdi></mat-option
                >
              }
            </mat-select>
          </mat-form-field>
        </div>
      }
    </div>
    @if (failed()) {
      <div class="alert alert-danger" role="alert">
        {{ 'diagnosis.referrals.loadFailed' | transloco }}
      </div>
    }
    <app-data-table
      [name]="texts() + '.title' | transloco"
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="query().page"
      [pageSize]="query().pageSize"
      [loading]="loading()"
      (pageChange)="turnTo($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('student') {
            <a [routerLink]="['/diagnosis/referrals', row.id]"
              ><bdi>{{ row.student | dxName }}</bdi></a
            >
          }
          @case ('studentNumber') {
            <span dir="ltr" class="mono">{{ row.student.studentNumber }}</span>
          }
          @case ('branch') {
            <bdi>{{ (branchById().get(row.student.branchId) | localName) || '—' }}</bdi>
          }
          @case ('sentBy') {
            <bdi>{{ row.sentBy | dxName }}</bdi>
          }
          @case ('sentAt') {
            {{ row.sentAt | appDate }}
          }
          @case ('state') {
            <app-referral-state [state]="row.state" />
          }
        }
      </ng-template>
      @if (!failed()) {
        <app-empty-state empty [title]="texts() + '.empty' | transloco" />
      }
    </app-data-table>
  `,
})
export class ReferralsList {
  private readonly api = inject(DiagnosisApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly scope = inject(SpecialEducationScopeService).scope;
  private readonly myBranches = inject(BranchContextService).branches;
  private readonly translations = translationChanges();

  /** From the route data. */
  readonly mine = input.required<boolean>();
  // From the URL.
  readonly state = input<string>();
  readonly branchId = input<string>();
  readonly page = input<string>();
  readonly pageSize = input<string>();

  protected readonly states = REFERRAL_STATES;
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly texts = computed(
    () => `diagnosis.referrals.${this.mine() ? 'mine' : 'toDecide'}`,
  );
  protected readonly query = computed(() =>
    referralQuery(this.mine(), {
      state: this.state(),
      branchId: this.branchId(),
      page: this.page(),
      pageSize: this.pageSize(),
    }),
  );

  /** The branches to filter by. A Head Supervisor acts in every branch, so theirs include all they can work in. */
  protected readonly branches = computed(() => {
    const scope = this.scope();
    const all = [...scope.supervisorBranches, ...(scope.isHeadSupervisor ? this.myBranches() : [])];
    return [...new Map(all.map((b) => [b.id, b])).values()];
  });
  protected readonly branchById = computed(() => new Map(this.branches().map((b) => [b.id, b])));
  protected readonly byBranch = computed(() => !this.mine() && this.branches().length > 1);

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
      ...(this.byBranch() ? [column('branch', 'referrals.fields.branch')] : []),
      ...(this.mine() ? [] : [column('sentBy', 'referrals.fields.sentBy')]),
      column('sentAt', 'referrals.fields.sentAt', '9rem'),
      column('state', 'referrals.fields.state', '8rem'),
    ];
  });

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      tap(() => {
        this.loading.set(true);
        this.failed.set(false);
      }),
      switchMap(({ branchId, ...query }) =>
        (this.mine()
          ? this.api.myReferrals(query)
          : this.api.referrals({ ...query, branchId })
        ).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(NO_REFERRALS);
          }),
        ),
      ),
      tap(() => this.loading.set(false)),
    ),
    { initialValue: NO_REFERRALS },
  );

  protected turnTo({ page, pageSize }: PageQuery): void {
    this.go({ page: String(page), pageSize: String(pageSize) });
  }

  protected go(change: ReferralListParams): void {
    void this.router.navigate([], { queryParams: change, queryParamsHandling: 'merge' });
  }
}
