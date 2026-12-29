import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '@shared';
import { EducationalDiagnosisState, SectionState } from '../data-access/section-models';

const DIAGNOSIS_TONES: Record<EducationalDiagnosisState, TagTone> = {
  InProgress: 'information',
  Submitted: 'waiting',
  Approved: 'success',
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
  Open: 'information',
  Returned: 'waiting',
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

/** An exact percentage as it is shown. */
export function wholePercent(percentage: number): string {
  return `${Math.round(percentage)}%`;
}

/** Radio buttons in a line that look like buttons: `.choices > label > input[type=radio] + span`. */
export const CHOICE_STYLES = `
  /* Numbers go from the start of the line, so 0 is on the right in Arabic. */
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-block-start: 8px;
  }
  .choices label {
    position: relative;
    cursor: pointer;
  }
  .choices input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .choices span {
    display: grid;
    place-items: center;
    min-inline-size: 40px;
    block-size: 40px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    font-variant-numeric: tabular-nums;
  }
  .choices input:checked + span {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: #fff;
    font-weight: 700;
  }
  .choices input:focus-visible + span {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }
`;
