import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SessionRecordStore } from '../data-access/session-record.store';
import { hasResult } from '../data-access/session-values';
import { IepResultPipe } from '../ui/result-text';

/** On the card of an objective: why its result was refused, and what is not saved because of it. */
@Component({
  selector: 'app-refused-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepResultPipe, TranslocoPipe],
  template: `
    @if (refused(); as r) {
      <div class="alert alert-danger" role="alert">
        <div>
          {{ r.key | transloco }}
          @if (isLost()) {
            <div>
              {{ 'iep.record.notSavedValue' | transloco }}
              <strong>{{ r.value | iepResult: r.objective }}</strong>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: '.alert { margin: 0; }',
})
export class RefusedResultText {
  private readonly store = inject(SessionRecordStore);

  readonly objectiveId = input.required<string>();
  protected readonly refused = computed(() => this.store.refused().get(this.objectiveId()));
  protected readonly isLost = computed(() => hasResult(this.refused()?.value));
}
