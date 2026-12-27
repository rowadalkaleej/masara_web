import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { LanguageService, PortalLinks } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, EmptyState, PageHeader, Tag } from '@shared';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import {
  MyNotifications,
  NotificationItem,
  NotificationsApi,
} from '../data-access/notifications.api';

const EMPTY: MyNotifications = {
  unreadCount: 0,
  page: { items: [], page: 1, pageSize: 20, totalCount: 0 },
};

/** The signed-in user's notifications (F3, G1): newest first, unread and handled ones marked; opening one marks it
 * read, and so does its button, which does not open it. */
@Component({
  selector: 'app-my-notifications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PageHeader, EmptyState, AppDatePipe, MatButton, MatSlideToggle, Tag],
  template: `
    <app-page-header
      [title]="'notifications.title' | transloco"
      [subtitle]="'notifications.unread' | transloco: { n: data().unreadCount }"
    >
      <div actions>
        <button
          matButton="outlined"
          type="button"
          (click)="readAll()"
          [disabled]="!data().unreadCount"
        >
          {{ 'notifications.markAllRead' | transloco }}
        </button>
      </div>
    </app-page-header>
    <mat-slide-toggle [checked]="unreadOnly()" (change)="unreadOnly.set($event.checked)">
      {{ 'notifications.unreadOnly' | transloco }}
    </mat-slide-toggle>
    <ul class="list">
      @for (n of data().page.items; track n.id) {
        <li [class.unread]="!n.readAt && !n.handledAt">
          <button #item type="button" class="item" (click)="open(n)">
            <strong>{{ title(n) }}</strong>
            <span>{{ body(n) }}</span>
            <span class="muted">{{ n.createdAt | appDate: 'datetime' }}</span>
            @if (n.handledAt) {
              <app-tag>{{ 'notifications.handled' | transloco }}</app-tag>
            }
          </button>
          @if (!n.readAt && !n.handledAt) {
            <!-- The button goes, so the message takes the focus. -->
            <button matButton type="button" (click)="item.focus(); markRead(n)">
              {{ 'notifications.markRead' | transloco }}
              <span class="cdk-visually-hidden">{{ title(n) }}</span>
            </button>
          }
        </li>
      }
    </ul>
    @if (!data().page.items.length) {
      <app-empty-state [title]="'notifications.empty' | transloco" />
    }
    @if (data().page.totalCount > data().page.pageSize) {
      <nav class="pager" [attr.aria-label]="'notifications.pages' | transloco">
        <button matButton type="button" [disabled]="page() <= 1" (click)="page.set(page() - 1)">
          {{ 'notifications.previous' | transloco }}
        </button>
        <span>{{ 'notifications.pageOf' | transloco: { page: page(), pages: pages() } }}</span>
        <button
          matButton
          type="button"
          [disabled]="page() >= pages()"
          (click)="page.set(page() + 1)"
        >
          {{ 'notifications.next' | transloco }}
        </button>
      </nav>
    }
  `,
  styles: `
    .pager {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
    }
    .list {
      list-style: none;
      padding: 0;
      margin: 16px 0;
      display: grid;
      gap: 8px;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 4px 8px;
    }
    .item {
      flex: 1 1 20rem;
      min-inline-size: 0;
      display: grid;
      gap: 4px;
      text-align: start;
      padding: 12px 16px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      font: inherit;
      color: inherit;
      cursor: pointer;
    }
    .unread .item {
      border-inline-start: 4px solid var(--color-gold);
    }
  `,
})
export class MyNotificationsPage {
  private readonly api = inject(NotificationsApi);
  private readonly language = inject(LanguageService);
  private readonly links = inject(PortalLinks);
  protected readonly unreadOnly = signal(false);
  protected readonly page = signal(1);
  private readonly reload = signal(0);
  protected readonly data = toSignal(
    combineLatest([
      toObservable(this.unreadOnly),
      toObservable(this.page),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([unread, page]) =>
        this.api.mine({ unread, page, pageSize: 20 }).pipe(catchError(() => of(EMPTY))),
      ),
    ),
    { initialValue: EMPTY },
  );

  protected title(n: NotificationItem): string {
    return this.language.code() === 'ar' ? n.titleAr : n.titleEn;
  }

  protected body(n: NotificationItem): string {
    return this.language.code() === 'ar' ? n.bodyAr : n.bodyEn;
  }

  protected readonly pages = computed(() =>
    Math.max(1, Math.ceil(this.data().page.totalCount / this.data().page.pageSize)),
  );

  protected open(n: NotificationItem): void {
    const go = () =>
      n.link?.startsWith('/')
        ? void this.links.open(n.link, n.portal)
        : this.reload.update((x) => x + 1);
    if (n.readAt) {
      go();
      return;
    }
    this.api.markRead(n.id).subscribe({ next: go, error: go });
  }

  /** Dismisses it without following its link. */
  protected markRead(n: NotificationItem): void {
    const again = () => this.reload.update((x) => x + 1);
    this.api.markRead(n.id).subscribe({ next: again, error: again });
  }

  protected readAll(): void {
    this.api.markAllRead().subscribe(() => this.reload.update((x) => x + 1));
  }
}
