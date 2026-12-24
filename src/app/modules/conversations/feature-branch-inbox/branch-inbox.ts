import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
} from '@shared';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationItem, Page } from '../data-access/models';
import { ConversationStatusTag } from '../ui/conversation-status';
import { showNotFoundOn404 } from '../ui/not-found';

const EMPTY: Page<ConversationItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

/** The branch inbox of the active branch, the conversation written in last first. The branch switcher opens another
 * branch's. */
@Component({
  selector: 'app-branch-inbox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    AppDatePipe,
    LocalNamePipe,
    StudentNamePipe,
    ConversationStatusTag,
  ],
  template: `
    <app-page-header
      [title]="'conversations.inbox.title' | transloco"
      [subtitle]="branch ? (branch | localName) : ('conversations.inbox.noBranch' | transloco)"
    />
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
          @case ('title') {
            <a [routerLink]="['/conversations', row.id]"
              ><bdi>{{ row.title }}</bdi></a
            >
          }
          @case ('kind') {
            {{ 'conversations.kinds.' + row.kind | transloco }}
          }
          @case ('student') {
            {{ row.student | studentName }}
          }
          @case ('status') {
            <app-conversation-status [status]="row.status" reader="staff" />
          }
          @case ('lastMessageAt') {
            <span dir="ltr">{{ row.lastMessageAt | appDate: 'datetime' }}</span>
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'conversations.inbox.empty' | transloco" />
    </app-data-table>
  `,
})
export class BranchInbox {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  // Read once: switching branch opens the page again. Following the switch here would ask for the new branch's inbox
  // before that, and a 404 would replace the page the switcher is about to reopen.
  protected readonly branch = inject(BranchContextService).activeBranch();
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: EMPTY.pageSize });
  protected readonly loading = signal(false);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (field: string) => this.transloco.translate(`conversations.fields.${field}`);
    return [
      { field: 'title', header: t('title') },
      { field: 'student', header: t('student') },
      { field: 'kind', header: t('kind'), width: '8rem' },
      { field: 'status', header: t('status'), width: '12rem' },
      { field: 'lastMessageAt', header: t('lastMessageAt'), width: '10rem' },
    ];
  });

  protected readonly result = toSignal(
    toObservable(this.paging).pipe(
      switchMap(({ page, pageSize }) => {
        if (!this.branch) return of(EMPTY);
        this.loading.set(true);
        return this.api.branchInbox(this.branch.id, { page, pageSize }).pipe(
          catchError((e: ApiError) => {
            showNotFoundOn404(this.router, e);
            return of(EMPTY);
          }),
          tap(() => this.loading.set(false)),
        );
      }),
    ),
    { initialValue: EMPTY },
  );
}
