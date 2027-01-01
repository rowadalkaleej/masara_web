import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, Tag, TextLangDirective } from '@shared';
import { IepObjective } from '../data-access/models';
import { IepStore } from '../data-access/iep.store';
import { ProgressAverage } from '../data-access/progress-models';
import { shownResult } from '../data-access/session-values';
import { IepCountPipe } from './count-text';
import { IepIsolatedPipe } from './iep-ui';
import { MeasureText } from './measure-text';

/** The percent is worked out from this many sessions, once there are as many. */
const SESSIONS = 3;

/** How far the student is on an objective: the percent, and always the latest result beside it. Nothing before the first result. */
@Component({
  selector: 'app-objective-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepCountPipe,
    IepIsolatedPipe,
    MeasureText,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    @let o = objective();
    @if (o.progress; as p) {
      @if (p.latest; as latest) {
        @if (p.percent !== null) {
          <span class="percent">
            <span class="bar" aria-hidden="true"
              ><span [style.inline-size.%]="p.percent"></span
            ></span>
            <strong>{{
              'iep.progress.percent' | transloco: { percent: (p.percent + '%' | iepIsolated) }
            }}</strong>
          </span>
        }
        <span>
          {{ 'iep.progress.latest' | transloco }}
          <app-measure-text [value]="result()" [type]="o.measurementType" [unit]="o.unit" />
          · <bdi>{{ latest.date | appDate }}</bdi>
        </span>
        @if (p.percent !== null && saysOnWhat()) {
          @if (p.basedOn === 0) {
            <span class="muted">{{ 'iep.progress.noneCounts' | transloco }}</span>
          } @else if (p.basedOn < sessions) {
            <span class="muted">{{ p.basedOn | iepCount: 'iep.progress.basedOn' }}</span>
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 16px;
      font-variant-numeric: tabular-nums;
    }
    :host:empty {
      display: none;
    }
    .percent {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .bar {
      inline-size: 8rem;
      block-size: 6px;
      border-radius: 3px;
      overflow: hidden;
      background: var(--color-border);
    }
    .bar span {
      display: block;
      block-size: 100%;
      background: var(--color-primary);
    }
    /* Paper often has no backgrounds. The number says it all. */
    @media print {
      .bar {
        display: none;
      }
    }
  `,
})
export class ObjectiveProgressView {
  private readonly store = inject(IepStore);

  readonly objective =
    input.required<Pick<IepObjective, 'progress' | 'measurementType' | 'unit'>>();

  protected readonly sessions = SESSIONS;
  /** A printed copy can reach the guardians, who are not told on how many sessions a percent is based. */
  protected readonly saysOnWhat = computed(() => !this.store.isOnPaper());
  protected readonly result = computed(() => {
    const { progress, measurementType } = this.objective();
    return progress?.latest ? shownResult(progress.latest.value, measurementType) : null;
  });
}

/** The progress of a goal or of the whole IEP, in one line. Its place shows it only when an objective counts. */
@Component({
  selector: 'app-progress-average',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepIsolatedPipe, Tag, TranslocoPipe],
  template: `
    @if (average(); as a) {
      @if (a.percent !== null) {
        {{ 'iep.progress.average' | transloco: { percent: (a.percent + '%' | iepIsolated) } }} ·
      }
      {{ 'iep.progress.mastered' | transloco: { mastered: a.mastered, of: a.of } }}
      @if (isMastered()) {
        <app-tag tone="success">{{ 'iep.objectives.statuses.Mastered' | transloco }}</app-tag>
      }
    }
  `,
  styles: `
    :host {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ProgressAverageText {
  readonly average = input.required<ProgressAverage | null>();
  /** Of a goal. */
  readonly isMastered = input(false);
}
