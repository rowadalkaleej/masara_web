import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { BranchContextService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  AppDatePipe,
  BarAction,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  Tag,
  TitleActions,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { filter } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { LiveConnection } from '../data-access/live-connection';
import { changesLists } from '../data-access/live-events';
import { liveProblem } from '../data-access/live-problem';
import { EMPTY_PAGE, InboxItem, Page } from '../data-access/models';
import { Reloads } from '../data-access/reloads';
import { followWaitingCount } from '../data-access/waiting-count';
import { SupervisorScope } from '../data-access/supervisor-scope';
import { ConversationStatusTag } from '../ui/conversation-status';
import { ConversationTitlePipe } from '../ui/conversation-title';
import { LiveNotice } from '../ui/live-notice';
import { showNotFoundOn404 } from '../ui/not-found';
import { ResponseTimeDialog } from './response-time-dialog';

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
    ConversationTitlePipe,
    LiveNotice,
    MatButton,
    Tag,
    TitleActions,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'conversations.inbox.title' | transloco"
      [subtitle]="branch | localName"
    >
      <app-title-actions actions [inBar]="actions()" />
    </app-page-header>
    <app-live-notice [problem]="liveProblem()" (resumed)="live.resume()" />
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
        [name]="'conversations.inbox.title' | transloco"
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
                ><bdi>{{ row | conversationTitle }}</bdi></a
              >
            }
            @case ('kind') {
              {{ 'conversations.kinds.' + row.kind | transloco }}
            }
            @case ('student') {
              <bdi>{{ row.student | studentName }}</bdi>
            }
            @case ('status') {
              @if (row.isHidden) {
                <!-- It waits for nobody. -->
                <app-tag>{{ 'conversations.history.hidden.label' | transloco }}</app-tag>
              } @else {
                <div [class.overdue]="row.isOverdue">
                  <app-conversation-status [status]="row.status" reader="staff" />
                  @if (row.isOverdue) {
                    <app-tag tone="problem">{{
                      'conversations.inbox.overdue' | transloco
                    }}</app-tag>
                  }
                </div>
              }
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
  styles: `
    /* Only where there are two labels: every other row keeps the height of the table. */
    .overdue {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding-block: 4px;
    }
  `,
})
export class BranchInbox {
  private readonly api = inject(ConversationsApi);
  protected readonly live = inject(LiveConnection);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly scope = inject(SupervisorScope);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  // Read once: switching branch opens the page again. Following the switch here would ask for the new branch's inbox
  // before that, and a 404 would replace the page the switcher is about to reopen.
  protected readonly branch = inject(BranchContextService).activeBranch();
  protected readonly actions = computed<BarAction[]>(() => {
    if (!this.branch) return [];
    const all: (BarAction | false)[] = [
      // The others who read the inbox may not know the response time.
      this.scope.isSupervisor() && {
        key: 'response-time',
        labelKey: 'conversations.responseTime.title',
        run: () => this.openResponseTime(),
      },
      // Only they ask the guardians to do activities.
      ...(this.scope.supervisesActiveBranch()
        ? [
            {
              key: 'new-conversation',
              labelKey: 'conversations.start.title',
              link: '/conversations/new',
            },
            {
              key: 'activity-request',
              labelKey: 'conversations.activityRequest.title',
              isMain: true,
              link: '/conversations/activity-request',
            },
          ]
        : []),
    ];
    return all.filter((action) => action !== false);
  });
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
  protected readonly result = signal<Page<InboxItem>>(EMPTY_PAGE);
  private readonly reloads = new Reloads<Page<InboxItem>>(
    {
      request: (quiet) => {
        const branchId = this.branch!.id;
        const { page, pageSize } = this.paging();
        if (quiet) return this.api.branchInbox(branchId, { page, pageSize }, true);
        this.failed.set(false);
        this.loading.set(true);
        return this.api.branchInbox(branchId, { page, pageSize });
      },
      next: (result) => {
        this.failed.set(false);
        this.loading.set(false);
        this.result.set(result);
      },
      error: (e) => {
        showNotFoundOn404(this.router, e);
        this.loading.set(false);
        this.failed.set(e.status !== 404);
      },
    },
    inject(DestroyRef),
  );
  protected readonly liveProblem = liveProblem(this.reloads);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (field: string) => this.transloco.translate(`conversations.fields.${field}`);
    return [
      { field: 'title', header: t('title') },
      { field: 'student', header: t('student') },
      { field: 'kind', header: t('kind'), width: '8rem' },
      { field: 'status', header: t('status'), width: '8rem', noWrap: true },
      { field: 'lastMessageAt', header: t('lastMessageAt'), width: '10rem' },
    ];
  });

  constructor() {
    if (!this.branch) return;
    toObservable(this.paging)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reloads.now());
    // The API tells of every branch whose conversations the person reads; asking again is cheaper than knowing which.
    this.live
      .events(inject(DestroyRef))
      .pipe(filter(changesLists))
      .subscribe(() => this.reloads.soon());
    followWaitingCount();
  }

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

  private openResponseTime(): void {
    this.dialog
      .open<ResponseTimeDialog, void, boolean>(ResponseTimeDialog, {
        width: '28rem',
        maxWidth: 'calc(100vw - 32px)',
      })
      .afterClosed()
      .subscribe((saved) => {
        // Nothing is told when it changes, and other conversations may be overdue now.
        if (saved) this.reloads.now();
      });
  }

  protected retry(): void {
    this.reloads.now();
  }
}
