import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, CompanyBrandingService, NAV_ITEMS } from '@core';

/** Navy side navigation built from every module's `NAV_ITEMS`; the active item's icon turns gold. */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, TranslocoPipe, MatIcon],
  template: `
    <nav class="side" [attr.aria-label]="'layout.mainNavigation' | transloco">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          @if (branding.logoUrl(); as logo) {
            <img [src]="logo" alt="" />
          } @else {
            <img src="brand/mark.png" alt="" />
          }
        </span>
        <span>
          <span class="brand-name">{{ branding.name() ?? ('app.name' | transloco) }}</span>
          <span class="brand-sub">{{ 'app.tagline' | transloco }}</span>
        </span>
      </div>
      @if (items().length) {
        <div class="nav-sec">{{ 'layout.administration' | transloco }}</div>
      }
      <ul>
        @for (item of items(); track item.route) {
          <li>
            <a
              class="nav"
              [routerLink]="item.route"
              routerLinkActive="on"
              ariaCurrentWhenActive="page"
            >
              @if (item.icon) {
                <mat-icon class="masara-icon-sm" [svgIcon]="item.icon" aria-hidden="true" />
              }
              <span>{{ item.labelKey | transloco }}</span>
            </a>
          </li>
        }
      </ul>
      <div class="product">{{ 'app.poweredBy' | transloco }}</div>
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
      padding-block: 12px 20px;
      padding-inline: 10px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-block: 4px 16px;
      padding-inline: 10px;
    }
    .brand-mark {
      inline-size: 34px;
      block-size: 34px;
      border-radius: 9px;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 17px;
      overflow: hidden;
    }
    .brand-mark img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: contain;
      background: #fff;
    }
    .brand-name {
      display: block;
      font-size: 17px;
      font-weight: 700;
      line-height: 1.2;
    }
    .brand-sub {
      display: block;
      font-size: 12px;
      color: var(--color-nav-section);
    }
    .nav-sec {
      font-size: 11.5px;
      font-weight: 700;
      color: var(--color-nav-section);
      padding-block: 14px 4px;
      padding-inline: 10px;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .nav {
      display: flex;
      align-items: center;
      gap: 10px;
      min-block-size: 36px;
      padding-inline: 10px;
      border-radius: var(--radius-sm);
      color: var(--color-nav-text);
      text-decoration: none;
      font-weight: 500;
    }
    .nav:hover {
      background: rgb(255 255 255 / 8%);
      color: #fff;
    }
    .nav.on {
      background: rgb(255 255 255 / 14%);
      color: #fff;
      font-weight: 600;
    }
    .nav.on .mat-icon {
      color: var(--color-gold);
    }
    .nav:focus-visible {
      outline-color: var(--color-gold);
    }
    .product {
      margin-block-start: auto;
      padding-block-start: 16px;
      padding-inline: 10px;
      font-size: 11.5px;
      color: var(--color-nav-section);
    }
  `,
})
export class Sidebar {
  private readonly auth = inject(AuthService);
  protected readonly branding = inject(CompanyBrandingService);
  private readonly allItems = (inject(NAV_ITEMS, { optional: true }) ?? []).flat();

  /** Items whose permissions the user holds in the active branch. */
  protected readonly items = computed(() =>
    this.allItems.filter(
      (item) => !item.permissions?.length || this.auth.hasPermissionAny(item.permissions),
    ),
  );
}
