import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective } from '@shared';
import { PersonRef } from '../data-access/models';
import { ProposalInput } from '../data-access/section-models';
import { DxNamePipe } from '../ui/diagnosis-ui';
import { NoteText } from '../ui/note-fields';

/** A decision for a skill item as its readers see it: proposed or confirmed, by whom and when. */
@Component({
  selector: 'app-decision-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DxNamePipe, NoteText, TextLangDirective],
  template: `
    @let d = decision();
    <p>
      <strong>{{ 'diagnosis.sections.proposals.decisions.' + d.decision | transloco }}</strong>
      @if (d.priority !== null) {
        · {{ 'diagnosis.sections.proposals.priority' | transloco }}
        <bdi dir="ltr">{{ d.priority }}</bdi>
      }
    </p>
    @if (d.note) {
      <app-note-text [note]="d.note" [isInternal]="d.isNoteInternal" />
    }
    <p class="muted">
      {{ byKey() | transloco }} <bdi>{{ by() | dxName }}</bdi> ·
      <bdi>{{ at() | appDate: 'datetime' }}</bdi>
    </p>
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 4px 0;
    }
  `,
})
export class DecisionText {
  readonly decision = input.required<Omit<ProposalInput, 'itemId'>>();
  /** The translation key of the words before the name: "Proposed by" or "Confirmed by". */
  readonly byKey = input.required<string>();
  readonly by = input.required<PersonRef>();
  readonly at = input.required<string>();
}
