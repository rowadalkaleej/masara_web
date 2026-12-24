import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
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
import { EMPTY, catchError, combineLatest, switchMap, tap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationItem, EMPTY_PAGE, Page } from '../data-access/models';
import { ConversationStatusTag } from '../ui/conversation-status';
import { showNotFoundOn404 } from '../ui/not-found';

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
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="'conversations.inbox.title' | transloco"
      [subtitle]="branch | localName"
    />
    @if (!branch) {
      <app-empty-state [title]="'conversations.inbox.noBranch' | transloco" />
    } @else if (failed()) {
      <div class="card">
        <p>{{ 'conversations.failed' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="retry()">
          {{ 'conversations.retry' | transloco }}
        </button>
      </div>
    } @else {
      <app-data-table
        [columns]="columns()"
        [items]="result().items"
        [totalCount]="result().totalCount"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="loading()"
        (pageChange)="onPage($event)"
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
              <bdi>{{ row.student | studentName }}</bdi>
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
    }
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
  // Query parameters (component input binding).
  readonly page = input<string>();
  readonly pageSize = input<string>();
  readonly branchId = input<string>();
  /** The page counts only for the branch it was opened in: the address outlives a switch to another one. */
  protected readonly paging = computed<PageQuery>(() => ({
    page: this.branchId() === this.branch?.id ? Math.max(1, Number(this.page()) || 1) : 1,
    pageSize: Number(this.pageSize()) || EMPTY_PAGE.pageSize,
  }));
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly reload = signal(0);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (field: string) => this.transloco.translate(`conversations.fields.${field}`);
    return [
      { field: 'title', header: t('title') },
      { field: 'student', header: t('student') },
      { field: 'kind', header: t('kind'), width: '8rem' },
      { field: 'status', header: t('status'), width: '8rem' },
      { field: 'lastMessageAt', header: t('lastMessageAt'), width: '10rem' },
    ];
  });

  protected readonly result = toSignal(
    combineLatest([toObservable(this.paging), toObservable(this.reload)]).pipe(
      switchMap(([{ page, pageSize }]) => {
        if (!this.branch) return EMPTY;
        this.failed.set(false);
        this.loading.set(true);
        return this.api.branchInbox(this.branch.id, { page, pageSize }).pipe(
          catchError((e: ApiError) => {
            showNotFoundOn404(this.router, e);
            this.failed.set(e.status !== 404);
            return EMPTY;
          }),
          tap(() => this.loading.set(false)),
        );
      }),
    ),
    { initialValue: EMPTY_PAGE as Page<ConversationItem> },
  );

  protected onPage({ page, pageSize }: PageQuery): void {
    void this.router.navigate([], {
      queryParams: {
        page: page > 1 ? page : null,
        pageSize: pageSize !== EMPTY_PAGE.pageSize ? pageSize : null,
        branchId: page > 1 ? this.branch?.id : null,
      },
      replaceUrl: true,
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
