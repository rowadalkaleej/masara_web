import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LostRecord } from '../data-access/session-record.store';
import { RecordDifferences } from './record-differences';

/** What was on the page and can no longer be saved. */
@Component({
  selector: 'app-lost-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RecordDifferences, TranslocoPipe],
  template: `
    @let l = lost();
    <strong>{{ 'iep.record.moved.lost' | transloco }}</strong>
    <app-record-differences
      [page]="l.page"
      [other]="l.saved"
      [board]="l.board"
      [sides]="[{ labelKey: 'iep.record.conflict.here', record: l.page }]"
    />
  `,
})
export class LostRecordText {
  readonly lost = input.required<LostRecord>();
}
