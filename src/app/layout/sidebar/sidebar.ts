import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, NAV_ITEMS } from '@core';

@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, TranslocoPipe],
  template: `
    <nav class="sidebar" [attr.aria-label]="'layout.mainNavigation' | transloco">
      <ul>
        @for (item of items(); track item.route) {
          <li>
            <a [routerLink]="item.route" routerLinkActive="active">{{
              item.labelKey | transloco
            }}</a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    .sidebar {
      inline-size: 15rem;
      block-size: 100%;
      padding-block: 1rem;
      background: var(--color-surface);
      border-inline-end: 1px solid var(--color-border);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    a {
      display: block;
      padding-block: 0.5rem;
      padding-inline: 1.5rem;
      color: inherit;
      text-decoration: none;
    }
    a.active {
      background: var(--color-active);
      border-inline-start: 3px solid var(--color-primary);
    }
  `,
})
export class Sidebar {
  private readonly auth = inject(AuthService);
  private readonly allItems = (inject(NAV_ITEMS, { optional: true }) ?? []).flat();

  // Permission filtering switches on once sign-in is wired to the Identity API.
  protected readonly items = computed(() =>
    this.allItems.filter(
      (item) =>
        !item.permissions?.length ||
        !this.auth.isAuthenticated() ||
        this.auth.hasPermission(item.permissions),
    ),
  );
}
