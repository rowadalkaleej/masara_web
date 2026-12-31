import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { WaitsDirective } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { NewDrafts } from '../data-access/new-drafts';

/** The button that prepares the next IEP from the open one, for who may. The page shows why it was refused. */
@Component({
  selector: 'app-prepare-next',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, WaitsDirective],
  template: `
    @if (store.iep(); as i) {
      @if (i.canPrepareNext) {
        <button
          matButton="outlined"
          type="button"
          [appWaits]="drafts.making() || store.busy()"
          (click)="drafts.prepareNext(i.id, outdated)"
        >
          {{ 'iep.next.prepare.open' | transloco }}
        </button>
      }
    }
  `,
})
export class PrepareNext {
  protected readonly drafts = inject(NewDrafts);
  protected readonly store = inject(IepStore);
  protected readonly outdated = (): void => this.store.refresh();
}
