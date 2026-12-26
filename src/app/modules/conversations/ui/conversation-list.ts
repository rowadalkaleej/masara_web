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
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import { AppDatePipe, EmptyState, PageQuery } from '@shared';
import { Observable, filter } from 'rxjs';
import { LiveConnection } from '../data-access/live-connection';
import { changesLists } from '../data-access/live-events';
import { liveProblem } from '../data-access/live-problem';
import { ConversationItem, ConversationReader, EMPTY_PAGE, Page } from '../data-access/models';
import { Reloads } from '../data-access/reloads';
import { ConversationStatusTag } from './conversation-status';
import { LiveNotice } from './live-notice';

/** Reads one page of the list; quietly when the person did not ask for it. */
export type ConversationsLoad = (
  query: PageQuery,
  quiet: boolean,
) => Observable<Page<ConversationItem>>;

/** A list of conversations that is read by page and kept up to date, the one written in last first. */
@Component({
  selector: 'app-conversation-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    EmptyState,
    AppDatePipe,
    StudentNamePipe,
    ConversationStatusTag,
    LiveNotice,
    MatButton,
  ],
  template: `
    <app-live-notice [problem]="liveProblem()" (resumed)="live.resume()" />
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
              <app-conversation-status [status]="c.status" [reader]="reader()" />
            </a>
          </li>
        }
      </ul>
      @if (!r.items.length) {
        <app-empty-state [title]="empty()" />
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
  protected readonly live = inject(LiveConnection);
  private readonly router = inject(Router);
  readonly load = input.required<ConversationsLoad>();
  readonly page = input.required<number>();
  /** The side the statuses are worded for. */
  readonly reader = input.required<ConversationReader>();
  /** What to say when there are none. */
  readonly empty = input.required<string>();
  protected readonly failed = signal(false);
  protected readonly result = signal<Page<ConversationItem> | null>(null);
  private readonly reloads = new Reloads<Page<ConversationItem>>(
    {
      request: (quiet) => {
        const query = { page: this.page(), pageSize: EMPTY_PAGE.pageSize };
        if (!quiet) this.failed.set(false);
        return this.load()(query, quiet);
      },
      next: (result) => {
        this.failed.set(false);
        this.result.set(result);
      },
      error: () => this.failed.set(true),
    },
    inject(DestroyRef),
  );
  protected readonly liveProblem = liveProblem(this.reloads);
  protected readonly pages = computed(() => {
    const r = this.result() ?? EMPTY_PAGE;
    return Math.max(1, Math.ceil(r.totalCount / r.pageSize));
  });

  constructor() {
    toObservable(this.page)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reloads.now());
    this.live
      .events(inject(DestroyRef))
      .pipe(filter(changesLists))
      .subscribe(() => this.reloads.soon());
  }

  protected openPage(page: number): void {
    void this.router.navigate([], {
      queryParams: { page: page > 1 ? page : null },
      replaceUrl: true,
    });
  }

  protected retry(): void {
    this.reloads.now();
  }
}
