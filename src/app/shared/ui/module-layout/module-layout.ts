import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { injectNavViewer, isNavVisible } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface ModuleNavLink {
  labelKey: string;
  route: string;
  /** Shown when the user holds any of these. */
  anyOf?: readonly string[];
  /** Shown when the user holds all of these in the whole organization, and not only in the active branch. */
  organizationWide?: readonly string[];
  /** Also shown to special education Supervisors; without `anyOf`, only to them. */
  supervisors?: boolean;
  /** Also shown to who holds one of these system roles in any branch; without `anyOf`, only to them. */
  roles?: readonly string[];
  exact?: boolean;
}

export interface ModuleNavGroup {
  labelKey?: string;
  links: readonly ModuleNavLink[];
}

/**
 * A module's pages with its secondary navigation on the inline-start side (left in English, right in Arabic):
 * grouped links filtered by permission, collapsing behind a menu button on narrow screens. A menu that would hold
 * one link is not shown, and the page has the full width. Groups come from the route's `data.nav`.
 */
@Component({
  selector: 'app-module-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe, MatButton, MatIcon],
  template: `
    <div class="layout" [class.with-menu]="hasMenu()">
      @if (hasMenu()) {
        <button
          matButton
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
      }
      <div class="content"><router-outlet /></div>
    </div>
  `,
  styles: `
    /* The module menu is a flush white column between the main menu and the page (design rules §1): the host
       cancels the shell padding, and the content column puts it back so the title bar can attach to its top. */
    :host {
      display: block;
      margin-block: calc(-1 * var(--page-pad-block-start, 0px))
        calc(-1 * var(--page-pad-block-end, 0px));
      margin-inline: calc(-1 * var(--page-pad-inline, 0px));
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: stretch;
      min-block-size: calc(100vh - 72px);
    }
    .with-menu {
      grid-template-columns: 15rem minmax(0, 1fr);
    }
    .content {
      min-inline-size: 0;
      padding-block: var(--page-pad-block-start, 24px) var(--page-pad-block-end, 32px);
      padding-inline: var(--page-pad-inline, 24px);
    }
    .nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
      background: var(--color-surface);
      border-inline-end: 1px solid var(--color-border);
      padding-block: 12px;
    }
    .group {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-text-muted);
      padding-block: 12px 4px;
      padding-inline: 16px;
    }
    .nav a {
      display: flex;
      align-items: center;
      min-block-size: 40px;
      padding-inline: 16px;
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
        min-block-size: 0;
      }
      .with-menu {
        grid-template-rows: auto auto 1fr;
      }
      .toggle {
        display: flex;
        inline-size: 100%;
        justify-content: flex-start;
        min-block-size: 44px;
        padding-inline: 16px;
        --mat-button-text-container-shape: 0;
        --mat-button-text-label-text-color: var(--color-primary-ink);
        background: var(--color-surface);
        border-block-end: 1px solid var(--color-border);
      }
      .nav {
        display: none;
        border-inline-end: 0;
        border-block-end: 1px solid var(--color-border);
      }
      .nav.open {
        display: flex;
      }
    }
    /* Like the menu of the shell, it is not on paper. */
    @media print {
      .layout {
        display: block;
      }
      .layout .nav,
      .layout .toggle {
        display: none;
      }
    }
  `,
})
export class ModuleLayout {
  private readonly viewer = injectNavViewer();

  /** From the route data. */
  readonly nav = input.required<readonly ModuleNavGroup[]>();
  readonly titleKey = input.required<string>();

  protected readonly open = signal(false);

  protected readonly groups = computed(() =>
    this.nav()
      .map((g) => ({ ...g, links: g.links.filter((l) => isNavVisible(l, this.viewer)) }))
      .filter((g) => g.links.length > 0),
  );

  protected readonly hasMenu = computed(
    () => this.groups().reduce((count, group) => count + group.links.length, 0) > 1,
  );
}
