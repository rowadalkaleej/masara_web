import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface ModuleNavLink {
  labelKey: string;
  route: string;
  /** Shown when the user holds any of these. */
  anyOf?: readonly string[];
  exact?: boolean;
}

export interface ModuleNavGroup {
  labelKey?: string;
  links: readonly ModuleNavLink[];
}

/**
 * A module's pages with its secondary navigation on the inline-start side (left in English, right in Arabic):
 * grouped links filtered by permission, collapsing behind a menu button on narrow screens. Groups come from the
 * route's `data.nav`.
 */
@Component({
  selector: 'app-module-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe, MatButton, MatIcon],
  template: `
    <div class="layout">
      <button
        matButton="outlined"
        type="button"
        class="toggle"
        (click)="open.set(!open())"
        [attr.aria-expanded]="open()"
        aria-controls="module-nav"
      >
        <mat-icon svgIcon="menu" /> {{ titleKey() | transloco }}
      </button>
      <nav
        id="module-nav"
        class="nav"
        [class.open]="open()"
        [attr.aria-label]="titleKey() | transloco"
      >
        @for (group of groups(); track $index) {
          @if (group.labelKey) {
            <div class="group">{{ group.labelKey | transloco }}</div>
          }
          @for (l of group.links; track l.route) {
            <a
              [routerLink]="l.route"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: !!l.exact }"
              (click)="open.set(false)"
              >{{ l.labelKey | transloco }}</a
            >
          }
        }
      </nav>
      <div class="content"><router-outlet /></div>
    </div>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: 15rem minmax(0, 1fr);
      gap: 24px;
      align-items: start;
    }
    .nav {
      position: sticky;
      inset-block-start: 16px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md, 8px);
      padding: 8px;
    }
    .group {
      font-size: 12px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--color-text-muted);
      padding: 10px 10px 4px;
    }
    .nav a {
      display: flex;
      align-items: center;
      min-block-size: 40px;
      padding-inline: 12px;
      border-radius: 6px;
      color: var(--color-primary-ink);
      text-decoration: none;
      font-size: 14px;
    }
    .nav a:hover {
      background: var(--color-surface-muted);
    }
    .nav a.active {
      background: var(--color-primary);
      color: #fff;
      font-weight: 700;
      box-shadow: inset 4px 0 0 var(--color-gold);
    }
    :host-context([dir='rtl']) .nav a.active {
      box-shadow: inset -4px 0 0 var(--color-gold);
    }
    .toggle {
      display: none;
    }
    @media (max-width: 1024px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
        gap: 12px;
      }
      .toggle {
        display: inline-flex;
        justify-self: start;
      }
      .nav {
        display: none;
        position: static;
      }
      .nav.open {
        display: flex;
      }
    }
  `,
})
export class ModuleLayout {
  private readonly auth = inject(AuthService);

  /** From the route data. */
  readonly nav = input.required<readonly ModuleNavGroup[]>();
  readonly titleKey = input.required<string>();

  protected readonly open = signal(false);

  protected readonly groups = computed(() =>
    this.nav()
      .map((g) => ({
        ...g,
        links: g.links.filter((l) => !l.anyOf || this.auth.hasPermissionAny(l.anyOf)),
      }))
      .filter((g) => g.links.length > 0),
  );
}
