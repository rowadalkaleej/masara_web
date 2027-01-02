import { HttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { MatIconButton, MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { APP_CONFIG, LanguageService, Portal, PortalLinks } from '@core';
import { MenuFocusDirective, Sentence } from '@shared';
import { catchError, finalize, of } from 'rxjs';

interface BellItem {
  id: string;
  titleAr: string;
  titleEn: string;
  link: string | null;
  createdAt: string;
  readAt: string | null;
  portal: Portal | null;
}

interface BellPage {
  unreadCount: number;
  page: { items: BellItem[] };
}

/** How often the unread count is refreshed while the app is open. */
const REFRESH_MS = 60_000;

/**
 * The bell in the top bar (students plan, notifications.md): the unread count and the five newest unread in-app
 * notifications. Opening one marks it read and follows its link; "See all" opens `/notifications`. The layout may
 * not import feature modules, so this calls the API directly.
 */
@Component({
  selector: 'app-notification-bell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    RouterLink,
    MatIconButton,
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    MatDivider,
    Sentence,
  ],
  template: `
    <button
      matIconButton
      type="button"
      class="bell"
      [matMenuTriggerFor]="menu"
      (menuOpened)="load()"
      [attr.aria-label]="'layout.notifications.open' | transloco: { count: shown() }"
    >
      <mat-icon svgIcon="notifications" />
      @if (unread() > 0) {
        <span class="badge" aria-hidden="true">{{ shown() }}</span>
      }
    </button>
    <mat-menu #menu="matMenu" xPosition="before" class="bell-menu">
      <div class="head">{{ 'layout.notifications.title' | transloco }}</div>
      <mat-divider />
      @for (n of items(); track n.id) {
        <button mat-menu-item type="button" (click)="open(n)">
          <span class="title"
            ><app-sentence [text]="language.code() === 'ar' ? n.titleAr : n.titleEn"
          /></span>
        </button>
      } @empty {
        <div class="empty">{{ noItemsKey() | transloco }}</div>
      }
      <mat-divider />
      <div class="foot">
        <a matButton routerLink="/notifications">{{ 'layout.notifications.all' | transloco }}</a>
      </div>
    </mat-menu>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .badge {
      position: absolute;
      /* Beside the upper corner of the icon, in both directions: the button is 40 px, the icon 24 px in its middle. */
      inset-block-start: -2px;
      inset-inline-start: 24px;
      min-inline-size: 18px;
      block-size: 18px;
      padding-inline: 4px;
      border-radius: 9px;
      background: var(--color-gold);
      color: var(--color-primary-ink);
      font-size: 12px;
      font-weight: 700;
      line-height: 18px;
      text-align: center;
      pointer-events: none;
    }
    .head {
      padding: 8px 16px;
      font-weight: 700;
    }
    .empty {
      padding: 12px 16px;
      color: var(--color-text-muted);
    }
    .title {
      white-space: normal;
    }
    .foot {
      display: flex;
      justify-content: center;
      padding: 4px;
    }
  `,
})
export class NotificationBell {
  private readonly http = inject(HttpClient);
  private readonly links = inject(PortalLinks);
  private readonly url = `${inject(APP_CONFIG).apiBaseUrl}/v1/notifications/me`;
  protected readonly language = inject(LanguageService);

  protected readonly unread = signal(0);
  /** On the badge and in the name of the button, which has to contain what the button shows (WCAG 2.5.3). */
  protected readonly shown = computed(() => (this.unread() > 99 ? '99+' : `${this.unread()}`));
  protected readonly items = signal<BellItem[]>([]);
  /** Why the menu has no items: "none" only when that was read. */
  protected readonly noItemsKey = signal('common.loading');

  private readonly document = inject(DOCUMENT);
  private loading = false;

  constructor() {
    this.load();
    // Review fix: no polling while the tab is hidden; refresh as soon as it is shown again.
    const timer = setInterval(() => {
      if (this.document.visibilityState !== 'hidden') this.load();
    }, REFRESH_MS);
    const shown = () => {
      if (this.document.visibilityState === 'visible') this.load();
    };
    this.document.addEventListener('visibilitychange', shown);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', shown);
    });
  }

  protected load(): void {
    if (this.loading) return; // a slow answer is not overlapped by the next tick
    this.loading = true;
    this.http
      .get<BellPage>(this.url, { params: { unread: true, pageSize: 5 } })
      .pipe(
        catchError(() => of(null)),
        finalize(() => (this.loading = false)),
      )
      .subscribe((page) => {
        this.noItemsKey.set(page ? 'layout.notifications.empty' : 'common.loadFailed');
        if (!page) return;
        this.unread.set(page.unreadCount);
        this.items.set(page.page.items);
      });
  }

  protected open(item: BellItem): void {
    this.http
      .post(`${this.url}/${item.id}/read`, null)
      .pipe(catchError(() => of(null)))
      .subscribe(() => this.load());
    if (item.link) void this.links.open(item.link, item.portal);
  }
}
