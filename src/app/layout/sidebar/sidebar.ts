import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AuthService,
  NAV_GROUPS,
  NAV_ITEMS,
  NavBadgesService,
  NavGroup,
  NavItem,
  SpecialEducationScopeService,
  activeNavItem,
  injectNavViewer,
  isNavVisible,
} from '@core';

/** Some entries of the menu, under the heading of their group or above the groups. */
interface NavSection {
  group: NavGroup | null;
  items: NavItem[];
}

/** Navy side navigation built from every module's `NAV_ITEMS`, in groups: school logo on a gold-edged band; the active
 * item is a white tab with a gold edge (redesign option A). */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatIcon],
  template: `
    <nav class="side" [attr.aria-label]="'layout.mainNavigation' | transloco">
      <div class="brand">
        <img class="logo" src="brand/logo-horizontal-white.png" [alt]="'app.name' | transloco" />
      </div>
      @for (section of sections(); track section.group) {
        @if (section.group; as group) {
          <div class="nav-sec" [id]="'nav-group-' + group">
            {{ 'nav.groups.' + group | transloco }}
          </div>
        }
        <!-- The role is said again because Safari takes it from a list without bullets. -->
        <ul
          role="list"
          [attr.aria-labelledby]="section.group ? 'nav-group-' + section.group : null"
        >
          @for (item of section.items; track item.route) {
            <li>
              <a
                class="nav"
                [routerLink]="item.route"
                [class.on]="item === active()"
                [attr.aria-current]="item === active() ? 'page' : null"
              >
                @if (item.icon) {
                  <mat-icon class="masara-icon-sm" [svgIcon]="item.icon" aria-hidden="true" />
                }
                <span>{{ item.labelKey | transloco }}</span>
                @if (badges().get(item.route); as count) {
                  <span class="badge" [attr.aria-label]="'layout.waiting' | transloco: { count }">{{
                    count
                  }}</span>
                }
              </a>
            </li>
          }
        </ul>
      }
      <div class="product">
        <span>{{ 'app.tagline' | transloco }}</span>
        <span>{{ 'app.poweredBy' | transloco }}</span>
      </div>
    </nav>
  `,
  styles: `
    .side {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 100%;
      background: var(--color-nav);
      color: #fff;
    }
    .brand {
      display: flex;
      align-items: center;
      min-block-size: 72px;
      padding-inline: 18px;
      background: var(--color-nav-deep);
      border-block-end: 3px solid var(--color-gold);
    }
    .logo {
      display: block;
      block-size: 44px;
      inline-size: auto;
      max-inline-size: 100%;
    }
    .nav-sec {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-nav-section);
      padding-block: 4px;
      padding-inline: 24px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding-block: 0 12px;
      padding-inline: 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .brand + ul {
      padding-block-start: 12px;
    }
    .nav {
      display: flex;
      align-items: center;
      gap: 12px;
      min-block-size: 40px;
      padding-inline: 12px;
      border-radius: var(--radius-sm);
      color: var(--color-nav-text);
      text-decoration: none;
      font-size: 14px;
      font-weight: 400;
    }
    .nav:hover {
      background: rgb(255 255 255 / 10%);
      color: #fff;
    }
    .nav.on {
      background: #fff;
      color: var(--color-primary-ink);
      font-weight: 700;
      box-shadow: inset 4px 0 0 var(--color-gold);
    }
    :host-context([dir='rtl']) .nav.on {
      box-shadow: inset -4px 0 0 var(--color-gold);
    }
    .badge {
      margin-inline-start: auto;
      min-inline-size: 22px;
      padding-inline: 6px;
      border-radius: 10px;
      background: var(--color-gold);
      color: var(--color-primary-ink);
      font-size: 12px;
      font-weight: 700;
      line-height: 20px;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .nav.on .mat-icon {
      color: var(--color-primary);
    }
    .nav:focus-visible {
      outline-color: var(--color-gold);
    }
    .product {
      margin-block-start: auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-block: 14px;
      padding-inline: 18px;
      border-block-start: 1px solid rgb(255 255 255 / 10%);
      font-size: 12px;
      color: var(--color-nav-section);
    }
  `,
})
export class Sidebar {
  private readonly auth = inject(AuthService);
  private readonly scope = inject(SpecialEducationScopeService);
  private readonly viewer = injectNavViewer();
  private readonly allItems = (inject(NAV_ITEMS, { optional: true }) ?? [])
    .flat()
    .map((item) => ({ item, visible: item.visible?.() }));
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);
  private readonly badgeService = inject(NavBadgesService);
  protected readonly badges = this.badgeService.counts;

  constructor() {
    // Permissions are read again after sign-in, a branch switch and each token refresh: so is the supervision scope.
    effect(() => {
      this.auth.permissions();
      // A failure keeps the last answer; when there is none, the next navigation asks again.
      untracked(() => void this.scope.refresh().catch(() => undefined));
    });
    // Counts change as work is done on other pages: reload them on navigation when they are a minute old.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((e) => {
        this.url.set(e.urlAfterRedirects);
        if (this.auth.isAuthenticated()) {
          this.badgeService.refresh();
          void this.scope.ensure().catch(() => undefined);
        }
      });
  }

  /** Items the user may open in the active branch, by permission or as a Supervisor, and whose own rule holds. */
  protected readonly items = computed(() =>
    this.allItems
      .filter(({ item, visible }) => isNavVisible(item, this.viewer) && (!visible || visible()))
      .map(({ item }) => item),
  );

  /** The entries above the groups, then each group that has one. The Guardian portal has a short menu without headings. */
  protected readonly sections = computed<NavSection[]>(() => {
    const items = this.items();
    const sections: NavSection[] = [null, ...NAV_GROUPS]
      .map((group) => ({ group, items: items.filter((item) => (item.group ?? null) === group) }))
      .filter((section) => section.items.length);
    return this.auth.portal() === 'guardian'
      ? [{ group: null, items: sections.flatMap((section) => section.items) }]
      : sections;
  });

  protected readonly active = computed(() => activeNavItem(this.items(), this.url()));
}
