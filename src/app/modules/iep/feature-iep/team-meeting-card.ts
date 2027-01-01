import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { FormGroup } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, TextLangDirective } from '@shared';
import { Observable } from 'rxjs';
import { ATTENDEES_MAX, IepTeamMeeting } from '../data-access/activation-models';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { AttachedFile } from './attached-file';
import { fillUntouched, textControl } from './controls';
import { EditCard } from './edit-card';
import { FormFrame, HeldOnField, SectionForm, WrittenField, heldOnControl } from './section-form';

/** Records the team meeting, or corrects it. */
@Component({
  selector: 'app-team-meeting-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, FormFrame, HeldOnField, WrittenField],
  template: `
    <app-form-frame [error]="error()" (sent)="save()" (closed)="closed.emit()">
      <app-held-on-field
        [label]="'iep.teamMeeting.heldOn' | transloco"
        inputId="meeting-held-on"
        [control]="form.controls.heldOn"
      />
      <app-written-field
        [label]="'iep.teamMeeting.attendees' | transloco"
        inputId="meeting-attendees"
        [control]="form.controls.attendees"
        [max]="max"
        [required]="true"
      />
    </app-form-frame>
  `,
})
export class TeamMeetingForm extends SectionForm {
  /** Null while none was recorded. */
  readonly meeting = input.required<IepTeamMeeting | null>();

  protected readonly max = ATTENDEES_MAX;
  protected readonly form = new FormGroup({
    heldOn: heldOnControl('iep.errors.team_meeting.in_future'),
    attendees: textControl(ATTENDEES_MAX),
  });

  constructor() {
    super();
    effect(() => {
      const meeting = this.meeting();
      if (!meeting) return;
      const { heldOn, attendees } = meeting;
      untracked(() => fillUntouched(this.form, { heldOn, attendees }, [['heldOn'], ['attendees']]));
    });
  }

  protected isNew(): boolean {
    return !this.meeting();
  }

  protected isThere(): boolean {
    return true;
  }

  protected send(iep: Iep): Observable<Iep> {
    const { heldOn, attendees } = this.form.getRawValue();
    return this.api.saveTeamMeeting(iep, { heldOn, attendees: attendees.trim() });
  }
}

/** The one team meeting about the IEP, with its signed copy. It is optional, so who only reads sees nothing while there is none. */
@Component({
  selector: 'app-team-meeting-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    AttachedFile,
    EditCard,
    IepPersonPipe,
    TeamMeetingForm,
    TextLangDirective,
  ],
  template: `
    @let i = iep();
    @let m = i.teamMeeting;
    <app-edit-card
      #card
      titleKey="iep.teamMeeting.title"
      [canEdit]="i.canEdit"
      [editKey]="m ? 'iep.edit' : 'iep.teamMeeting.record'"
    >
      <ng-template #editor>
        <app-team-meeting-form [meeting]="m" (closed)="card.close()" />
      </ng-template>
      @if (m) {
        <dl class="fields">
          <dt>{{ 'iep.teamMeeting.heldOn' | transloco }}</dt>
          <dd>
            <bdi>{{ m.heldOn | appDate }}</bdi>
          </dd>
          <dt>{{ 'iep.teamMeeting.attendees' | transloco }}</dt>
          <dd class="text">
            <bdi>{{ m.attendees }}</bdi>
          </dd>
          <dt>{{ 'iep.teamMeeting.recordedBy' | transloco }}</dt>
          <dd>
            <bdi>{{ m.recordedBy | iepPerson }}</bdi> · <bdi>{{ m.recordedAt | appDate }}</bdi>
          </dd>
        </dl>
      } @else {
        <p class="muted">{{ 'iep.teamMeeting.none' | transloco }}</p>
      }
      @if (m) {
        <div below>
          <h3>{{ 'iep.teamMeeting.copy.file' | transloco }}</h3>
          <app-attached-file
            kind="signedCopy"
            [iepId]="i.id"
            [file]="m.signedCopy"
            [earlier]="m.earlierCopies"
            [canEdit]="i.canEdit"
          />
        </div>
      }
    </app-edit-card>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      [below] {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
    `,
  ],
})
export class TeamMeetingCard implements HasUnsavedChanges {
  readonly iep = input.required<Iep>();
  private readonly form = viewChild(TeamMeetingForm);
  private readonly file = viewChild(AttachedFile);

  hasUnsavedChanges(): boolean {
    return [this.form(), this.file()].some((part) => part?.hasUnsavedChanges());
  }
}
