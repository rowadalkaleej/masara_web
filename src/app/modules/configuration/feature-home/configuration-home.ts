import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, BranchContextService } from '@core';
import { PageHeader } from '@shared';
import { P } from '../data-access/permissions';

interface Entry {
  key: 'global' | 'branch' | 'guardianPortal' | 'history';
  link: string[];
  icon: string;
}

/** The settings screens the user may open: General (Global), Branch (the active one), the Guardian portal and Settings History. */
@Component({
  selector: 'app-configuration-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe, RouterLink, MatIcon],
  template: `
    <app-page-header
      [title]="'configuration.title' | transloco"
      [subtitle]="'configuration.subtitle' | transloco"
    />
    <ul class="entries" role="list">
      @for (e of entries(); track e.key) {
        <li>
          <a class="card entry" [routerLink]="e.link">
            <mat-icon [svgIcon]="e.icon" aria-hidden="true" />
            <span>
              <strong>{{ 'configuration.home.' + e.key + '.title' | transloco }}</strong>
              <span class="muted">{{ 'configuration.home.' + e.key + '.text' | transloco }}</span>
            </span>
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    .entries {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    }
    .entry {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      color: inherit;
      text-decoration: none;
      height: 100%;
    }
    .entry span {
      display: grid;
      gap: 4px;
    }
  `,
})
export class ConfigurationHome {
  private readonly auth = inject(AuthService);
  private readonly branch = inject(BranchContextService);

  protected readonly entries = computed<Entry[]>(() => {
    const has = (p: string) => this.auth.hasPermission(p);
    const branchId = this.branch.activeBranchId();
    const list: Entry[] = [];
    if (has(P.settingsView)) {
      list.push({ key: 'global', link: ['/configuration/settings/global'], icon: 'public' });
      if (branchId) {
        list.push({
          key: 'branch',
          link: ['/configuration/settings/branches', branchId],
          icon: 'store',
        });
      }
    }
    if (has(P.guardianPortalManage)) {
      list.push({
        key: 'guardianPortal',
        link: ['/configuration/guardian-portal'],
        icon: 'family_restroom',
      });
    }
    if (has(P.historyView)) {
      list.push({ key: 'history', link: ['/configuration/history'], icon: 'history' });
    }
    return list;
  });
}
