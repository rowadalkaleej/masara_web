import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasPermissionDirective, PageHeader } from '@shared';
import { P } from '../data-access/permissions';

/** The module's landing page: one card per area the user may open. */
@Component({
  selector: 'app-organization-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe, RouterLink, MatIcon, HasPermissionDirective],
  template: `
    <app-page-header
      [title]="'organization.title' | transloco"
      [subtitle]="'organization.subtitle' | transloco"
    />
    <div class="tiles">
      <a class="card tile" routerLink="company" *appHasPermission="P.companyView">
        <mat-icon svgIcon="apartment" aria-hidden="true" />
        <span>
          <strong>{{ 'organization.company.title' | transloco }}</strong>
          <span class="muted">{{ 'organization.company.subtitle' | transloco }}</span>
        </span>
      </a>
      <a class="card tile" routerLink="branches" *appHasPermission="P.branchesView">
        <mat-icon svgIcon="account_tree" aria-hidden="true" />
        <span>
          <strong>{{ 'organization.branches.title' | transloco }}</strong>
          <span class="muted">{{ 'organization.branches.subtitle' | transloco }}</span>
        </span>
      </a>
    </div>
  `,
  styles: `
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 16px;
    }
    .tile {
      display: flex;
      gap: 12px;
      align-items: center;
      color: inherit;
      text-decoration: none;
    }
    .tile:hover,
    .tile:focus-visible {
      border-color: var(--color-primary);
    }
    .tile strong,
    .tile .muted {
      display: block;
    }
  `,
})
export class OrganizationHome {
  protected readonly P = P;
}
