import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, appDateText, translationChanges } from '@shared';
import { ChartChange, ChartPoint, ObjectiveChartData } from '../data-access/progress-models';
import { shownResult } from '../data-access/session-values';
import {
  CHART_HEIGHT,
  ChartResult,
  LINE_HEIGHT,
  chartLayout,
  namesApart,
  resultsOf,
} from './chart-layout';
import { isolated } from './iep-ui';
import { MeasureText, measureWords } from './measure-text';
import { masteryRuleText } from './setting-text';

/** The point that an arrow key leads to. Time goes from left to right in either language. */
const KEYS: Record<string, (at: number, last: number) => number> = {
  ArrowLeft: (at) => Math.max(0, at - 1),
  ArrowRight: (at, last) => Math.min(last, at + 1),
  Home: () => 0,
  End: (_, last) => last,
};

/**
 * The results of an objective by held date, with its baseline, its target and what changed. The same is there as a table. Colour is never
 * the only sign: a level has its name at its end, a change its number, a session that does not count a hollow point, and a follow-up check
 * a shape of its own.
 */
@Component({
  selector: 'app-objective-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, MatButton, MeasureText, TranslocoPipe],
  template: `
    @let c = chart();
    <p class="said">{{ said() }}</p>
    <div #place class="drawing" dir="ltr">
      @if (layout(); as l) {
        <svg
          role="group"
          [attr.width]="width()"
          [attr.height]="height"
          [attr.aria-label]="
            (isForGuardian() ? 'iep.report.drawing' : 'iep.chart.drawing') | transloco
          "
          (pointerdown)="point($event)"
          (pointermove)="point($event)"
        >
          <g aria-hidden="true">
            @for (s of l.steps; track s.value) {
              <line
                class="step"
                [attr.x1]="l.plot.left"
                [attr.x2]="l.plot.right"
                [attr.y1]="s.y"
                [attr.y2]="s.y"
              />
              <text [attr.x]="l.plot.left - 6" [attr.y]="s.y + 4" text-anchor="end">
                {{ s.value }}{{ c.measurementType === 'PercentCorrect' ? '%' : '' }}
              </text>
            }
            @for (d of l.days; track d.date) {
              <text [attr.x]="d.x" [attr.y]="height - 6" [attr.text-anchor]="d.anchor">
                {{ d.date | appDate }}
              </text>
            }
            @for (m of l.marks; track m.date; let i = $index) {
              <g class="mark">
                <polyline
                  [attr.points]="
                    m.numberX + ',18 ' + m.x + ',' + l.plot.top + ' ' + m.x + ',' + l.plot.bottom
                  "
                />
                <circle [attr.cx]="m.numberX" cy="10" r="9" />
                <text [attr.x]="m.numberX" y="14" text-anchor="middle">{{ i + 1 }}</text>
              </g>
            }
            @for (level of levels(); track level.key) {
              <line
                class="level"
                [class.baseline]="level.key === 'baseline'"
                [attr.x1]="l.plot.left"
                [attr.x2]="l.plot.right"
                [attr.y1]="level.y"
                [attr.y2]="level.y"
              />
              <text class="end">
                @for (line of level.lines; track $index) {
                  <tspan [attr.x]="l.plot.right + 6" [attr.y]="level.nameY + $index * lineHeight">
                    {{ line }}
                  </tspan>
                }
              </text>
            }
            <polyline class="results" [attr.points]="l.line" />
            @if (l.results[chosen()]; as p) {
              <circle class="chosen" [attr.cx]="p.x" [attr.cy]="p.y" [attr.r]="l.radius + 4" />
            }
          </g>
          @for (p of l.results; track p.point.sessionId; let i = $index) {
            <g
              #dot
              class="point"
              role="img"
              [class.hollow]="p.point.belowMinimum"
              [attr.tabindex]="i === chosen() ? 0 : -1"
              [attr.aria-label]="textOf(p)"
              (focus)="chosen.set(i)"
              (keydown)="go($event)"
            >
              @if (p.isCheck) {
                <polygon [attr.points]="diamond(p.x, p.y, l.radius + 2)" />
              } @else {
                <circle [attr.cx]="p.x" [attr.cy]="p.y" [attr.r]="l.radius" />
              }
            </g>
          }
        </svg>
      }
    </div>
    <ul class="legend">
      <li>
        <svg class="sign" aria-hidden="true">
          <line class="results" x1="0" x2="28" y1="8" y2="8" />
          <circle class="point" cx="14" cy="8" r="4" />
        </svg>
        {{ 'iep.chart.result' | transloco }}
      </li>
      @if (c.followUpChecks.length) {
        <li>
          <svg class="sign" aria-hidden="true">
            <polygon class="point" [attr.points]="diamond(14, 8, 6)" />
          </svg>
          {{ 'iep.chart.followUpCheck' | transloco }}
        </li>
      }
      @if (hasBelowMinimum()) {
        <li>
          <svg class="sign" aria-hidden="true">
            <circle class="point hollow" cx="14" cy="8" r="4" />
          </svg>
          {{ 'iep.chart.belowMinimum' | transloco }}
        </li>
      }
      @if (c.target !== null) {
        <li>
          <svg class="sign" aria-hidden="true">
            <line class="level" x1="0" x2="28" y1="8" y2="8" />
          </svg>
          <span>
            {{ targetKey() | transloco }}:
            <app-measure-text [value]="c.target" [type]="c.measurementType" [unit]="c.unit" />
            · {{ 'iep.directions.' + c.direction | transloco }}
          </span>
        </li>
      }
      @if (c.baseline !== null) {
        <li>
          <svg class="sign" aria-hidden="true">
            <line class="level baseline" x1="0" x2="28" y1="8" y2="8" />
          </svg>
          <span>
            {{ 'iep.objectives.baseline' | transloco }}:
            <app-measure-text [value]="c.baseline" [type]="c.measurementType" [unit]="c.unit" />
          </span>
        </li>
      }
    </ul>
    @if (layout()?.marks; as marks) {
      @if (marks.length) {
        <h3>{{ 'iep.chart.changed' | transloco }}</h3>
        <ol class="changes">
          @for (m of marks; track m.date) {
            <li>
              <bdi>{{ m.date | appDate }}</bdi>
              @for (change of m.changes; track $index) {
                <div>{{ changeText(change) }}</div>
              }
            </li>
          }
        </ol>
      }
    }
    <button matButton="outlined" type="button" (click)="showsTable.set(!showsTable())">
      {{ (showsTable() ? 'iep.chart.hideTable' : 'iep.chart.showTable') | transloco }}
    </button>
    <div class="table" [class.cdk-visually-hidden]="!showsTable()">
      <table>
        <caption class="cdk-visually-hidden">
          {{
            'iep.chart.title' | transloco
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ 'iep.chart.date' | transloco }}</th>
            <th scope="col">{{ 'iep.chart.result' | transloco }}</th>
            @if (!isForGuardian()) {
              <th scope="col">{{ 'iep.chart.inProgress' | transloco }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of results(); track r.point.sessionId) {
            <tr>
              <td>
                <bdi>{{ r.point.heldDate | appDate }}</bdi>
              </td>
              <td>{{ valueOf(r.point) }}</td>
              @if (!isForGuardian()) {
                <td>
                  {{ remarkOf(r) ?? 'iep.chart.counts' | transloco }}
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      min-inline-size: 0;
      font-variant-numeric: tabular-nums;
    }
    .said {
      margin: 0 0 8px;
      font-weight: 700;
    }
    .drawing {
      block-size: 260px;
      overflow: hidden;
    }
    svg {
      display: block;
    }
    text {
      font-size: 12px;
      fill: var(--color-text-secondary);
    }
    .step {
      stroke: var(--color-border);
    }
    .results {
      fill: none;
      stroke: var(--color-primary);
      stroke-width: 2;
    }
    .level {
      stroke: var(--color-text);
      stroke-width: 1.5;
    }
    .baseline {
      stroke: var(--color-text-muted);
      stroke-dasharray: 6 4;
    }
    .end {
      fill: var(--color-text);
    }
    .mark polyline,
    .mark circle {
      fill: none;
      stroke: var(--color-text-muted);
    }
    .mark polyline {
      stroke-dasharray: 2 3;
    }
    .point {
      fill: var(--color-primary);
      stroke: var(--color-primary);
      stroke-width: 1.5;
    }
    .hollow {
      fill: var(--color-surface);
    }
    .chosen {
      fill: none;
      stroke: var(--color-primary);
      stroke-width: 1.5;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin: 12px 0;
      padding: 0;
      list-style: none;
      font-size: 13px;
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sign {
      flex: none;
      inline-size: 28px;
      block-size: 16px;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    .changes {
      display: grid;
      gap: 8px;
      margin: 0 0 16px;
      padding-inline-start: 24px;
    }
    .table {
      margin-block-start: 12px;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      border-block-end: 1px solid var(--color-border);
      text-align: start;
    }
    th {
      font-size: 13px;
      font-weight: 500;
      color: #fff;
      background: var(--color-primary);
    }
    /* A result is a number, so it stands at the end. */
    th:nth-child(2),
    td:nth-child(2) {
      text-align: end;
    }
  `,
})
export class ObjectiveChart {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();
  private readonly inWords = measureWords();

  readonly chart = input.required<ObjectiveChartData>();
  /** In their words, and without what counts for the staff alone. */
  readonly isForGuardian = input(false);

  private readonly place = viewChild.required<ElementRef<HTMLElement>>('place');
  private readonly dots = viewChildren<ElementRef<SVGElement>>('dot');

  protected readonly height = CHART_HEIGHT;
  protected readonly lineHeight = LINE_HEIGHT;
  /** That of its place. 0 before it is known. */
  protected readonly width = signal(0);
  protected readonly showsTable = signal(false);
  protected readonly results = computed(() => resultsOf(this.chart()));
  /** The point that is told about: the latest one at first. */
  protected readonly chosen = linkedSignal(() => this.results().length - 1);
  protected readonly layout = computed(() =>
    this.width() ? chartLayout(this.chart(), this.width()) : null,
  );
  protected readonly targetKey = computed(() =>
    this.isForGuardian() ? 'iep.report.numbers.target' : 'iep.objectives.target',
  );
  protected readonly hasBelowMinimum = computed(() =>
    this.results().some((r) => r.point.belowMinimum),
  );
  protected readonly said = computed(() => {
    const result = this.results()[this.chosen()];
    return result ? this.textOf(result) : '';
  });
  /** The baseline and the target, the higher one first. The words of a name stand below each other, so that it needs little width. */
  protected readonly levels = computed(() => {
    this.translations();
    const layout = this.layout();
    const { target, baseline } = this.chart();
    if (!layout) return [];
    const levels = [
      { key: 'target', nameKey: this.targetKey(), value: target },
      { key: 'baseline', nameKey: 'iep.objectives.baseline', value: baseline },
    ].flatMap(({ key, nameKey, value }) =>
      value === null
        ? []
        : [
            {
              key,
              y: layout.yOf(value),
              lines: this.transloco.translate<string>(nameKey).split(' '),
            },
          ],
    );
    levels.sort((a, b) => a.y - b.y);
    const nameYs = namesApart(levels.map(({ y, lines }) => ({ y, lines: lines.length })));
    return levels.map((level, i) => ({ ...level, nameY: nameYs[i] }));
  });

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(([{ contentRect }]) =>
        this.width.set(Math.floor(contentRect.width)),
      );
      observer.observe(this.place().nativeElement);
      destroyed.onDestroy(() => observer.disconnect());
    });
  }

  protected valueOf({ value }: ChartPoint): string {
    const { measurementType, unit } = this.chart();
    return this.inWords(shownResult(value, measurementType), measurementType, unit);
  }

  /** "12/04/2026: 7 / 10" */
  protected textOf(result: ChartResult): string {
    this.translations();
    const { point } = result;
    const text = `${isolated(this.dateText(point.heldDate))}: ${this.valueOf(point)}`;
    const remark = this.remarkOf(result);
    return remark ? `${text} · ${this.t(remark)}` : text;
  }

  /** Why it does not count. */
  protected remarkOf({ point, isCheck }: ChartResult): string | null {
    if (isCheck) return 'iep.chart.followUpCheck';
    return point.belowMinimum ? 'iep.chart.belowMinimum' : null;
  }

  protected diamond(x: number, y: number, r: number): string {
    return `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
  }

  protected changeText({ what, value, masteryRule }: ChartChange): string {
    this.translations();
    const { measurementType, unit } = this.chart();
    if (masteryRule) {
      return this.t(`iep.chart.changes.${what}`, {
        value: masteryRuleText(masteryRule, this.language.code(), (key, params) =>
          this.transloco.translate(key, params),
        ),
      });
    }
    return value === null
      ? this.t('iep.chart.changes.NoBaseline')
      : this.t(`iep.chart.changes.${what}`, { value: this.inWords(value, measurementType, unit) });
  }

  /** Tells about the point nearest to the pointer: on a phone they are too close to be hit one by one. */
  protected point(event: MouseEvent): void {
    const points = this.layout()?.results ?? [];
    const x = event.clientX - this.place().nativeElement.getBoundingClientRect().left;
    const distances = points.map((p) => Math.abs(p.x - x));
    if (points.length) this.chosen.set(distances.indexOf(Math.min(...distances)));
  }

  protected go(event: KeyboardEvent): void {
    const to = KEYS[event.key]?.(this.chosen(), this.dots().length - 1);
    if (to === undefined) return;
    event.preventDefault();
    this.dots()[to].nativeElement.focus();
  }

  private t(key: string, params: Record<string, string> = {}): string {
    return this.transloco.translate(key, params);
  }
}
