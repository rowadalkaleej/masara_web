import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import { AppDatePipe, EmptyState, PageHeader } from '@shared';
import { catchError, of, switchMap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationItem, Page } from '../data-access/models';
import { ConversationStatusTag } from '../ui/conversation-status';

const EMPTY: Page<ConversationItem> = { items: [], page: 1, pageSize: 20, totalCount: 0 };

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
    @if (result(); as r) {
      <ul class="list">
        @for (c of r.items; track c.id) {
          <li>
            <a class="card item" [routerLink]="['/conversations', c.id]">
              <strong class="title" dir="auto">{{ c.title }}</strong>
              <span>{{ c.student | studentName }}</span>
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
          <button matButton type="button" [disabled]="page() <= 1" (click)="page.set(page() - 1)">
            {{ 'conversations.mine.previous' | transloco }}
          </button>
          <span>{{
            'conversations.mine.pageOf' | transloco: { page: page(), pages: pages() }
          }}</span>
          <button
            matButton
            type="button"
            [disabled]="page() >= pages()"
            (click)="page.set(page() + 1)"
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
      justify-content: center;
      gap: 12px;
      margin-block-start: 16px;
    }
  `,
})
export class MyConversations {
  private readonly api = inject(ConversationsApi);
  protected readonly page = signal(1);
  protected readonly result = toSignal(
    toObservable(this.page).pipe(
      switchMap((page) =>
        this.api.mine({ page, pageSize: EMPTY.pageSize }).pipe(catchError(() => of(EMPTY))),
      ),
    ),
    { initialValue: null },
  );
  protected readonly pages = computed(() => {
    const r = this.result() ?? EMPTY;
    return Math.max(1, Math.ceil(r.totalCount / r.pageSize));
  });
}
