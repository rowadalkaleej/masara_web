import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe } from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';
import { IepIsolatedPipe } from '../ui/iep-ui';

/** Above the board: why the held date is not saved. Its field is in the sheet, which can be closed by then. */
@Component({
  selector: 'app-refused-day',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, TranslocoPipe],
  template: `
    @if (store.refusedDay(); as refused) {
      <div class="alert alert-danger" role="alert">
        {{
          refused.key
            | transloco: { startDate: (refused.startDate || null | appDate | iepIsolated) }
        }}
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .alert {
      margin-block: 12px 0;
    }
  `,
})
export class RefusedDay {
  protected readonly store = inject(SessionRecordStore);
}
