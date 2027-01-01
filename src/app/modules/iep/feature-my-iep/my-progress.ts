import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Tag, appDateText, translationChanges, TextLangDirective } from '@shared';
import {
  GuardianGoalProgress,
  GuardianObjectiveProgress,
  GuardianProgress,
} from '../data-access/guardian-models';
import { ProgressAverage } from '../data-access/progress-models';
import { shownResult } from '../data-access/session-values';
import { IepTextPipe, isolated } from '../ui/iep-ui';
import { MyStatus, plainMeasure } from './my-status';

const hasBegun = (goals: readonly GuardianGoalProgress[]): boolean =>
  goals.some((g) => g.objectives.some((o) => o.latest));

/** How far a child has come, for their guardian. There is no figure before there is a result to read beside it. */
@Component({
  selector: 'app-my-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, MyStatus, Tag, TranslocoPipe, TextLangDirective],
  template: `
    <h2 class="card-title">{{ 'iep.myIep.progress.title' | transloco }}</h2>
    @let p = progress();
    @if (begun(p.goals)) {
      <p class="average">{{ averageText(p) }}</p>
    }
    @if (explainsRating() && hasRating()) {
      <p class="muted">{{ 'iep.myIep.goals.rating' | transloco }}</p>
    }
    @for (g of p.goals; track $index) {
      <h3>
        <bdi>{{ g.subject ?? g.domain | iepText }}</bdi>
      </h3>
      @if (g.isMastered) {
        <app-tag class="goal-mark" tone="success">{{
          'iep.myIep.progress.goalReached' | transloco
        }}</app-tag>
      }
      @if (begun([g])) {
        <p class="average">{{ averageText(g) }}</p>
      }
      @for (o of g.objectives; track $index) {
        <div class="objective">
          <h4>
            <bdi>{{ o.performance | iepText }}</bdi>
          </h4>
          <app-my-status [status]="o.status" [hasEnded]="hasEnded()" />
          @if (resultText(o); as text) {
            <p>{{ text }}</p>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    h3,
    h4,
    p {
      margin: 0;
    }
    h3 {
      margin-block: 16px 4px;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    h4 {
      font-size: 14px;
      font-weight: 700;
    }
    .objective {
      display: grid;
      gap: 4px;
      padding-block: 12px;
    }
    .objective + .objective {
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class MyProgress {
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();
  private readonly inWords = plainMeasure();

  readonly progress = input.required<GuardianProgress>();
  /** The IEP ended, so nothing of it is still to come. */
  readonly hasEnded = input.required<boolean>();
  /** Nothing else on the page says what a score means. */
  readonly explainsRating = input.required<boolean>();

  protected readonly begun = hasBegun;
  protected readonly hasRating = computed(() =>
    this.progress().goals.some((g) =>
      g.objectives.some((o) => o.latest && o.measurementType === 'Rating'),
    ),
  );

  /** "On average, this is 50% of the way to the aims. Learned so far: 3 of 5." */
  protected averageText({ percent, mastered, of }: ProgressAverage): string {
    const learned = this.t('learned', { learned: isolated(mastered), of: isolated(of) });
    if (percent === null) return learned;
    return `${this.t('average', { percent: isolated(`${percent}%`) })} ${learned}`;
  }

  /** "This is 50% of the way from the start to the aim. The latest result: 7 out of 10, on 09/04/2026." */
  protected resultText(o: GuardianObjectiveProgress): string | null {
    if (!o.latest) return null;
    const latest = this.t('latest', {
      value: this.inWords(shownResult(o.latest.value, o.measurementType), o),
      on: isolated(this.dateText(o.latest.date)),
    });
    if (o.percent === null) return latest;
    return `${this.t('percent', { percent: isolated(`${o.percent}%`) })} ${latest}`;
  }

  private t(key: string, params: Record<string, string>): string {
    this.translations();
    return this.transloco.translate(`iep.myIep.progress.${key}`, params);
  }
}
