import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LanguageService, NavBadgesService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader, localName } from '@shared';
import { BranchOverview } from '../data-access/overview-models';
import { Overview } from './overview';

/** The overview of a branch on an address of its own: for the Head Supervisor, and for whoever reads it. Both come from their home page. */
@Component({
  selector: 'app-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, Overview, PageHeader, RouterLink, TranslocoPipe],
  template: `
    <app-page-header [title]="'iep.overview.title' | transloco" [subtitle]="branch()">
      <div actions>
        <a matButton="outlined" routerLink="/home">{{ 'iep.overview.back' | transloco }}</a>
      </div>
    </app-page-header>
    <app-overview
      [branchId]="branchId()"
      (opened)="shown.set($event)"
      (changed)="badges.refresh(true)"
    />
  `,
})
export class OverviewPage {
  protected readonly badges = inject(NavBadgesService);
  private readonly language = inject(LanguageService);

  /** From the route. */
  readonly branchId = input.required<string>();

  protected readonly shown = linkedSignal<string, BranchOverview | null>({
    source: this.branchId,
    computation: () => null,
  });
  protected readonly branch = computed(() => {
    const shown = this.shown();
    return shown ? localName(this.language.code(), shown.branchNameAr, shown.branchNameEn) : '';
  });
}
