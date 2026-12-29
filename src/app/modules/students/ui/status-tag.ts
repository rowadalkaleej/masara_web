import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '@shared';

const TONES: Record<string, TagTone> = {
  Applicant: 'waiting',
  Active: 'success',
  Suspended: 'problem',
  Withdrawn: 'neutral',
  Transferred: 'neutral',
  Graduated: 'information',
  Enrolled: 'success',
  Moved: 'neutral',
  Completed: 'information',
  Draft: 'neutral',
  Submitted: 'waiting',
  Approved: 'success',
  Published: 'information',
};

/** A student, enrolment or score status as a coloured tag, in the active language. */
@Component({
  selector: 'app-status-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{ 'students.statuses.' + status() | transloco }}</app-tag>`,
})
export class StatusTag {
  readonly status = input.required<string>();
  protected readonly tone = computed(() => TONES[this.status()] ?? 'neutral');
}
