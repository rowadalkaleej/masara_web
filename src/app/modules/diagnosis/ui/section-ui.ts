import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '@shared';
import { EducationalDiagnosisState, SectionState } from '../data-access/section-models';

const DIAGNOSIS_TONES: Record<EducationalDiagnosisState, TagTone> = {
  InProgress: 'primary',
  Submitted: 'gold',
  Cancelled: 'neutral',
};

/** The state of an educational diagnosis as a coloured tag. */
@Component({
  selector: 'app-educational-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'diagnosis.educational.states.' + state() | transloco
  }}</app-tag>`,
})
export class EducationalStateTag {
  readonly state = input.required<EducationalDiagnosisState>();
  protected readonly tone = computed(() => DIAGNOSIS_TONES[this.state()] ?? 'neutral');
}

const SECTION_TONES: Record<SectionState, TagTone> = {
  Open: 'primary',
  Returned: 'warning',
  Signed: 'success',
};

/** The state of a diagnosis section as a coloured tag. */
@Component({
  selector: 'app-section-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'diagnosis.sections.states.' + state() | transloco
  }}</app-tag>`,
})
export class SectionStateTag {
  readonly state = input.required<SectionState>();
  protected readonly tone = computed(() => SECTION_TONES[this.state()] ?? 'neutral');
}
