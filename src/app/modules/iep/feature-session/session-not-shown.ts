import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed } from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';
import { LostRecordText } from './lost-record';

/** In place of a session that is not there: it loads, or why it cannot be shown, with what was not saved in it. */
@Component({
  selector: 'app-session-not-shown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed, LostRecordText, TranslocoPipe],
  template: `
    @if (store.error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      @if (store.lost(); as lost) {
        <section class="card">
          <app-lost-record [lost]="lost" />
        </section>
      }
    } @else if (store.loading()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else {
      <app-load-failed (retry)="store.retry()" />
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
export class SessionNotShown {
  protected readonly store = inject(SessionRecordStore);
}
