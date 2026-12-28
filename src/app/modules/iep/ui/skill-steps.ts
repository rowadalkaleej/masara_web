import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SkillProgress } from '../data-access/report-models';

/**
 * How far a skill is: the five-step bar and its word. Without steps the word stands alone. A screen reader hears both in one text.
 */
@Component({
  selector: 'app-skill-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    @let p = progress();
    @let word = 'iep.report.words.' + p.word | transloco;
    @if (p.steps; as filled) {
      <span
        class="bar"
        role="img"
        [class.mastered]="p.word === 'Mastered'"
        [attr.aria-label]="'iep.report.steps' | transloco: { n: filled, word }"
      >
        @for (step of steps; track step) {
          <i [class.filled]="step <= filled"></i>
        }
      </span>
      <span class="word" aria-hidden="true">{{ word }}</span>
    } @else {
      <span class="word">{{ word }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
    }
    .bar {
      display: flex;
      gap: var(--step-gap, 4px);
    }
    i {
      inline-size: var(--step-inline-size, 28px);
      block-size: var(--step-block-size, 10px);
      border-radius: 5px;
      background: var(--color-border);
    }
    .filled {
      background: var(--color-primary);
    }
    .mastered .filled {
      background: var(--color-success);
    }
    .word {
      color: var(--color-text-secondary);
    }
  `,
})
export class SkillSteps {
  readonly progress = input.required<Pick<SkillProgress, 'word' | 'steps'>>();
  protected readonly steps = [1, 2, 3, 4, 5];
}
