import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective } from '@shared';
import { IepIsolatedPipe } from '../ui/iep-ui';

/** Says on top of a Final report that the IEP was reopened after it, and whether a new one is to come. */
@Component({
  selector: 'app-reopened-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, TranslocoPipe, TextLangDirective],
  template: `
    <p>
      {{ 'iep.report.reopened.note' | transloco: { date: (on() | appDate | iepIsolated) } }}
      @if (newOneComes()) {
        {{ 'iep.report.reopened.newOneComes' | transloco }}
      }
    </p>
    @if (reason(); as why) {
      <p class="reason">
        {{ 'iep.report.reopened.reason' | transloco }} <bdi>{{ why }}</bdi>
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 12px 16px;
      border-inline-start: 4px solid var(--color-gold);
      background: var(--color-gold-soft);
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
    .reason {
      margin-block-start: 4px;
      white-space: pre-wrap;
      color: var(--color-text-secondary);
    }
  `,
})
export class ReopenedNote {
  /** The day of the reopening. */
  readonly on = input.required<string>();
  /** A new Final report is to be expected. */
  readonly newOneComes = input.required<boolean>();
  /** For the staff only. */
  readonly reason = input<string | null>(null);
}
