import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DraftRefusal } from '../data-access/new-drafts';

/** Why no Draft was made. When there is one already, it leads there. */
@Component({
  selector: 'app-draft-refusal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe],
  template: `
    @if (refusal(); as r) {
      <div class="alert alert-danger" role="alert">
        <span>
          {{ r.key | transloco }}
          @if (r.draftIepId) {
            <a [routerLink]="['/iep/ieps', r.draftIepId]">{{ 'iep.list.openDraft' | transloco }}</a>
          }
        </span>
      </div>
    }
  `,
})
export class DraftRefusalAlert {
  readonly refusal = input.required<DraftRefusal | null>();
}
