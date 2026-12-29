import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  OnInit,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LevelBadge,
  PageQuery,
  translationChanges,
  AppDatePipe,
} from '@shared';
import { IdentityApi, SecurityEventQuery } from '../data-access/identity.api';
import { BranchOption, Page, SecurityEventItem } from '../data-access/models';
import { LocalNamePipe } from './local-name';
import { SecurityEventDetails } from './security-event-details';

const EMPTY: Page<SecurityEventItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/**
 * Security activity (BR-IAM-006): who did what to whom, when, where and in which scope. With `userId` it is
 * the Activity tab of a user; otherwise the full screen with type, branch and date filters. A row opens its
 * details.
 */
@Component({
  selector: 'app-security-events',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    AppDatePipe,
    TranslocoPipe,
    DataTable,
    EmptyState,
    LevelBadge,
    LocalNamePipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
  ],
  template: `
    @if (filters()) {
      <div class="toolbar">
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'identity.events.type' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="type()"
              (ngModelChange)="set(type, $event)"
              [aria-label]="'identity.events.type' | transloco"
            >
              <mat-option [value]="null">{{ 'identity.events.allTypes' | transloco }}</mat-option>
              @for (t of types(); track t) {
                <mat-option [value]="t">{{ 'identity.events.types.' + t | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'identity.users.branch' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="branchId()"
              (ngModelChange)="set(branchId, $event)"
              [aria-label]="'identity.users.branch' | transloco"
            >
              <mat-option [value]="null">{{ 'identity.users.allBranches' | transloco }}</mat-option>
              @for (b of branches(); track b.id) {
                <mat-option [value]="b.id">{{ b | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'identity.events.from' | transloco
          }}</span>
          <mat-form-field>
            <input
              matInput
              type="date"
              [ngModel]="from()"
              (ngModelChange)="set(from, $event)"
              [attr.aria-label]="'identity.events.from' | transloco"
            />
          </mat-form-field>
        </div>
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'identity.events.to' | transloco
          }}</span>
          <mat-form-field>
            <input
              matInput
              type="date"
              [ngModel]="to()"
              (ngModelChange)="set(to, $event)"
              [attr.aria-label]="'identity.events.to' | transloco"
            />
          </mat-form-field>
        </div>
        @if (type() || branchId() || from() || to()) {
          <button matButton type="button" (click)="clear()">
            {{ 'identity.events.clear' | transloco }}
          </button>
        }
      </div>
    }

    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="loading()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('occurredAt') {
            <span dir="ltr">{{ row.occurredAt | appDate: 'datetime-seconds' }}</span>
          }
          @case ('type') {
            <button class="link-button" type="button" (click)="open(row)">
              {{ 'identity.events.types.' + row.type | transloco }}
            </button>
          }
          @case ('actor') {
            {{ row.actorName ?? ('identity.events.system' | transloco) }}
          }
          @case ('target') {
            {{ row.targetName ?? row.targetEmail ?? '—' }}
          }
          @case ('scope') {
            @if (row.scopeType) {
              <app-level-badge [level]="row.scopeType" />
            } @else {
              —
            }
          }
          @default {
            <span dir="ltr">{{ row.ipAddress ?? '—' }}</span>
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'identity.events.empty' | transloco" />
    </app-data-table>
  `,
})
export class SecurityEvents implements OnInit {
  private readonly api = inject(IdentityApi);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  /** The Activity tab of one user; filters are hidden. */
  readonly userId = input<string | null>(null);
  readonly filters = input(true);

  protected readonly type = signal<string | null>(null);
  protected readonly branchId = signal<string | null>(null);
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  protected readonly types = signal<string[]>([]);
  protected readonly branches = signal<BranchOption[]>([]);
  private readonly translations = translationChanges();

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'occurredAt', header: t('identity.events.when'), width: '11rem' },
      { field: 'type', header: t('identity.events.type') },
      { field: 'actor', header: t('identity.events.actor') },
      { field: 'target', header: t('identity.events.target') },
      { field: 'scope', header: t('identity.events.scope'), width: '8rem' },
      { field: 'ip', header: t('identity.events.ip'), width: '9rem' },
    ];
  });

  private readonly query = computed<SecurityEventQuery>(() => ({
    ...this.paging(),
    userId: this.userId(),
    type: this.type(),
    branchId: this.branchId(),
    // Dates are local days: from the start of `from` to the end of `to`.
    from: this.from() ? new Date(`${this.from()}T00:00:00`).toISOString() : null,
    to: this.to()
      ? new Date(new Date(`${this.to()}T00:00:00`).getTime() + 86_400_000).toISOString()
      : null,
  }));

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      debounceTime(150),
      tap(() => this.loading.set(true)),
      switchMap((query) => this.api.securityEvents(query).pipe(catchError(() => of(EMPTY)))),
      tap(() => this.loading.set(false)),
    ),
    { initialValue: EMPTY },
  );

  ngOnInit(): void {
    if (this.filters()) {
      this.api.securityEventTypes().subscribe((types) => this.types.set(types));
      this.api
        .branches()
        .subscribe({ next: (b) => this.branches.set(b), error: () => this.branches.set([]) });
    }
  }

  protected set(target: { set(value: string | null): void }, value: string | null): void {
    target.set(value || null);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected clear(): void {
    this.type.set(null);
    this.branchId.set(null);
    this.from.set(null);
    this.to.set(null);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected open(event: SecurityEventItem): void {
    this.dialog.open(SecurityEventDetails, {
      data: event,
      width: '36rem',
      maxWidth: 'calc(100vw - 32px)',
    });
  }
}
