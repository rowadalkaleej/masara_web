import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '@shared';

const TONES: Record<string, TagTone> = {
  Applicant: 'warning',
  Active: 'success',
  Suspended: 'warning',
  Withdrawn: 'neutral',
  Transferred: 'neutral',
  Graduated: 'primary',
  Enrolled: 'success',
  Moved: 'neutral',
  Completed: 'primary',
  Draft: 'neutral',
  Submitted: 'warning',
  Approved: 'success',
  Published: 'primary',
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
