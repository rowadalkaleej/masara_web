import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import { AppDatePipe, EmptyState, Skeleton, TextLangDirective, WaitsDirective } from '@shared';
import { LiveProblem } from '../data-access/live-connection';
import { ConversationItem, ConversationReader, EMPTY_PAGE, Page } from '../data-access/models';
import { ConversationStatusTag } from './conversation-status';
import { ConversationTitlePipe } from './conversation-title';
import { LiveNotice } from './live-notice';

/** A list of conversations by page, the one written in last first. */
@Component({
  selector: 'app-conversation-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WaitsDirective,
    RouterLink,
    TranslocoPipe,
    EmptyState,
    AppDatePipe,
    StudentNamePipe,
    ConversationStatusTag,
    ConversationTitlePipe,
    LiveNotice,
    MatButton,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    <app-live-notice [problem]="problem()" (resumed)="resumed.emit()" />
    @if (failed()) {
      <div class="card">
        <p>{{ 'conversations.failed' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="retried.emit()">
          {{ 'conversations.retry' | transloco }}
        </button>
      </div>
    } @else if (result(); as r) {
      <ul class="list">
        @for (c of r.items; track c.id) {
          <li>
            <a class="card item" [routerLink]="['/conversations', c.id]">
              <strong class="title" dir="auto"
                ><bdi>{{ c | conversationTitle }}</bdi></strong
              >
              <span
                ><bdi>{{ c.student | studentName }}</bdi></span
              >
              <span class="muted">
                {{ 'conversations.kinds.' + c.kind | transloco }} ·
                <bdi>{{ c.lastMessageAt | appDate: 'datetime' }}</bdi>
              </span>
              <app-conversation-status [status]="c.status" [reader]="reader()" />
            </a>
          </li>
        }
      </ul>
      @if (!r.items.length) {
        <app-empty-state [title]="empty()" />
      }
      @if (r.totalCount > r.pageSize) {
        <nav class="pager" [attr.aria-label]="'conversations.list.pages' | transloco">
          <button
            matButton
            type="button"
            [appWaits]="false"
            [notNow]="page() <= 1 && 'conversations.list.isFirst'"
            (click)="pageChange.emit(page() - 1)"
          >
            {{ 'conversations.list.previous' | transloco }}
          </button>
          <span>{{
            'conversations.list.pageOf' | transloco: { page: page(), pages: pages() }
          }}</span>
          <button
            matButton
            type="button"
            [appWaits]="false"
            [notNow]="page() >= pages() && 'conversations.list.isLast'"
            (click)="pageChange.emit(page() + 1)"
          >
            {{ 'conversations.list.next' | transloco }}
          </button>
        </nav>
      }
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    :host {
      display: block;
    }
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
export class ConversationList {
  /** Null until it is read. */
  readonly result = input.required<Page<ConversationItem> | null>();
  readonly failed = input.required<boolean>();
  /** Why it may be out of date. */
  readonly problem = input.required<LiveProblem | null>();
  readonly page = input.required<number>();
  /** The side the statuses are worded for. */
  readonly reader = input.required<ConversationReader>();
  /** What to say when there are none. */
  readonly empty = input.required<string>();

  readonly pageChange = output<number>();
  readonly retried = output<void>();
  readonly resumed = output<void>();

  protected readonly pages = computed(() => {
    const r = this.result() ?? EMPTY_PAGE;
    return Math.max(1, Math.ceil(r.totalCount / r.pageSize));
  });
}
