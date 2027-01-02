import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageQuery,
  StatusBadge,
  translationChanges,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { OrganizationApi } from '../data-access/organization.api';

/** The users who hold a role in a branch, with those roles (BR-ORG-003). Loads when first shown. */
@Component({
  selector: 'app-branch-users',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    RouterLink,
    TranslocoPipe,
    DataTable,
    EmptyState,
    LoadFailed,
    StatusBadge,
    LocalNamePipe,
    TextLangDirective,
  ],
  template: `
    @if (users.failed()) {
      <app-load-failed (retry)="users.reload()" />
    } @else {
      <app-data-table
        [name]="'organization.details.users' | transloco"
        [columns]="columns()"
        [items]="users.value()?.items ?? []"
        [totalCount]="users.value()?.totalCount ?? 0"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="users.loading()"
        (pageChange)="paging.set($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('fullName') {
              <a [routerLink]="['/identity/users', row.id]"
                ><bdi>{{ row | personName }}</bdi></a
              >
            }
            @case ('email') {
              <span dir="ltr">{{ row.email }}</span>
            }
            @case ('roles') {
              @for (role of row.roles; track role.id; let last = $last) {
                <bdi>{{ role | localName }}</bdi>{{ last ? '' : '، ' }}
              }
            }
            @default {
              <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'organization.details.noUsers' | transloco" />
      </app-data-table>
    }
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

  protected readonly users = new Loaded(() =>
    this.api.branchUsers(this.branchId(), {
      ...this.paging(),
      // By the name that is shown.
      sort: this.lang() === 'en' ? 'nameEn' : 'name',
    }),
  );

  constructor() {
    effect(() => {
      this.branchId();
      this.paging();
      this.lang();
      untracked(() => this.users.reload());
    });
  }
}
