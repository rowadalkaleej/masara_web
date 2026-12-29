import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  effect,
  inject,
  input,
  runInInjectionContext,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed } from '@shared';
import { IepStudent } from '../data-access/models';
import { OverviewApi } from '../data-access/overview.api';
import { PagesShown } from '../data-access/pages-shown';
import { MasteryConfirming } from './mastery-confirming';
import { OverviewRowItem } from './overview-row';

/** The special education students of a branch for whom nothing waits, by name, a page at a time. */
@Component({
  selector: 'app-overview-nothing-waits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed, MatButton, OverviewRowItem, TranslocoPipe],
  template: `
    @for (s of pages.items(); track s.id) {
      <app-overview-row [student]="s" [branchId]="branchId()" />
    }
    @if (pages.failed()) {
      <app-load-failed (retry)="pages.retry()" />
    } @else if (!pages.items()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else if (pages.hasMore()) {
      <button matButton="outlined" type="button" (click)="pages.more()">
        {{ 'iep.overview.showMore' | transloco }}
      </button>
    }
  `,
  styles: `
    app-overview-row + app-overview-row {
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class OverviewNothingWaits implements OnInit {
  private readonly api = inject(OverviewApi);
  private readonly confirming = inject(MasteryConfirming);
  private readonly injector = inject(Injector);

  readonly branchId = input.required<string>();

  protected pages!: PagesShown<IepStudent>;

  constructor() {
    // Whoever has nothing left to decide about comes here. The first page is read anyway.
    const before = this.confirming.answers();
    effect(() => {
      if (this.confirming.answers() !== before) untracked(() => this.pages.first());
    });
  }

  ngOnInit(): void {
    runInInjectionContext(this.injector, () => {
      this.pages = new PagesShown(
        (page, size) => this.api.nothingWaits(this.branchId(), page, size),
        (s) => s.id,
      );
    });
  }
}
