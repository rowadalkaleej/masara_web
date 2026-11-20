import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageQuery,
  StatusBadge,
  translationChanges,
} from '@shared';
import { BranchUser, Page } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';

/** The users who hold a role in a branch, with those roles (BR-ORG-003). Loads when first shown. */
@Component({
  selector: 'app-branch-users',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, DataTable, EmptyState, StatusBadge, LocalNamePipe],
  template: `
    <app-data-table
      [columns]="columns()"
      [items]="users().items"
      [totalCount]="users().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('fullName') {
            <a [routerLink]="['/identity/users', row.id]">{{ row.fullName }}</a>
          }
          @case ('email') {
            <span dir="ltr">{{ row.email }}</span>
          }
          @case ('roles') {
            @for (role of row.roles; track role.id; let last = $last) {
              {{ role | localName }}{{ last ? '' : '، ' }}
            }
          }
          @default {
            <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'organization.details.noUsers' | transloco" />
    </app-data-table>
  `,
})
export class BranchUsers {
  private readonly api = inject(OrganizationApi);
  private readonly transloco = inject(TranslocoService);

  readonly branchId = input.required<string>();

  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 10 });
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'fullName', header: t('organization.details.name') },
      { field: 'email', header: t('organization.fields.email') },
      { field: 'roles', header: t('organization.details.roles') },
      { field: 'status', header: t('organization.fields.status'), width: '8rem' },
    ];
  });

  protected readonly users = toSignal(
    combineLatest([toObservable(this.branchId), toObservable(this.paging)]).pipe(
      switchMap(([id, paging]) =>
        this.api.branchUsers(id, paging).pipe(catchError(() => of(empty()))),
      ),
    ),
    { initialValue: empty() },
  );
}

function empty(): Page<BranchUser> {
  return { items: [], page: 1, pageSize: 10, totalCount: 0 };
}
