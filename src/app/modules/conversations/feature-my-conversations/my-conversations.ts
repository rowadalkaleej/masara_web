import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import { AppDatePipe, EmptyState, PageHeader } from '@shared';
import { EMPTY, catchError, combineLatest, switchMap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { EMPTY_PAGE } from '../data-access/models';
import { ConversationStatusTag } from '../ui/conversation-status';

/** A guardian's conversations about their own children, the one written in last first. */
@Component({
  selector: 'app-my-conversations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    AppDatePipe,
    StudentNamePipe,
    ConversationStatusTag,
    MatButton,
  ],
  template: `
    <app-page-header
      [title]="'conversations.mine.title' | transloco"
      [subtitle]="'conversations.mine.subtitle' | transloco"
    >
      <div actions>
        <a matButton="filled" routerLink="/conversations/ask">{{
          'conversations.ask.title' | transloco
        }}</a>
      </div>
    </app-page-header>
    @if (failed()) {
      <div class="card">
        <p>{{ 'conversations.failed' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="retry()">
          {{ 'conversations.retry' | transloco }}
        </button>
      </div>
    } @else if (result(); as r) {
      <ul class="list">
        @for (c of r.items; track c.id) {
          <li>
            <a class="card item" [routerLink]="['/conversations', c.id]">
              <strong class="title" dir="auto">{{ c.title }}</strong>
              <span
                ><bdi>{{ c.student | studentName }}</bdi></span
              >
              <span class="muted">
                {{ 'conversations.kinds.' + c.kind | transloco }} ·
                <bdi>{{ c.lastMessageAt | appDate: 'datetime' }}</bdi>
              </span>
              <app-conversation-status [status]="c.status" reader="guardian" />
            </a>
          </li>
        }
      </ul>
      @if (!r.items.length) {
        <app-empty-state [title]="'conversations.mine.empty' | transloco" />
      }
      @if (r.totalCount > r.pageSize) {
        <nav class="pager" [attr.aria-label]="'conversations.mine.pages' | transloco">
          <button matButton type="button" [disabled]="page() <= 1" (click)="openPage(page() - 1)">
            {{ 'conversations.mine.previous' | transloco }}
          </button>
          <span>{{
            'conversations.mine.pageOf' | transloco: { page: page(), pages: pages() }
          }}</span>
          <button
            matButton
            type="button"
            [disabled]="page() >= pages()"
            (click)="openPage(page() + 1)"
          >
            {{ 'conversations.mine.next' | transloco }}
          </button>
        </nav>
      }
    } @else {
      <p class="muted">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    .list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 8px;
    }
    .item {
      display: grid;
      gap: 4px;
      justify-items: start;
      text-decoration: none;
      color: inherit;
    }
    .item:hover {
      border-color: var(--color-primary);
    }
    .title {
      inline-size: 100%;
      overflow-wrap: anywhere;
    }
    .pager {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      margin-block-start: 16px;
    }
  `,
})
export class MyConversations {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  /** Query parameter (component input binding). */
  readonly page = input(1, {
    transform: (page: string | undefined) => Math.max(1, Number(page) || 1),
  });
  protected readonly failed = signal(false);
  private readonly reload = signal(0);
  protected readonly result = toSignal(
    combineLatest([toObservable(this.page), toObservable(this.reload)]).pipe(
      switchMap(([page]) => {
        this.failed.set(false);
        return this.api.mine({ page, pageSize: EMPTY_PAGE.pageSize }).pipe(
          catchError(() => {
            this.failed.set(true);
            return EMPTY;
          }),
        );
      }),
    ),
    { initialValue: null },
  );
  protected readonly pages = computed(() => {
    const r = this.result() ?? EMPTY_PAGE;
    return Math.max(1, Math.ceil(r.totalCount / r.pageSize));
  });

  protected openPage(page: number): void {
    void this.router.navigate([], {
      queryParams: { page: page > 1 ? page : null },
      replaceUrl: true,
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
