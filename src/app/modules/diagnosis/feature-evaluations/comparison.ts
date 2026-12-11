import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeader } from '@shared';
import { ComparisonRow, EvaluationComparison } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DX_STYLES, DxPairPipe, diagnosisErrorKey } from '../ui/diagnosis-ui';

/** Share of a heading's metrics at mastery, as a whole percent. */
export function share(atMastery: number, items: number): number {
  return items ? Math.round((atMastery * 100) / items) : 0;
}

/** This evaluation against the previous one (W6): per heading, the share at mastery; per metric, before and after. */
@Component({
  selector: 'app-dx-comparison',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, RouterLink, PageHeader, DxPairPipe, MatButton, MatIcon],
  template: `
    <app-page-header
      [title]="'diagnosis.comparison.title' | transloco"
      [subtitle]="'diagnosis.comparison.subtitle' | transloco"
    >
      <div actions>
        <a matButton [routerLink]="['/diagnosis/evaluations', id()]">
          <mat-icon svgIcon="arrow_back" /> {{ 'diagnosis.common.back' | transloco }}
        </a>
      </div>
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (data(); as c) {
      @if (!c.previousEvaluationId) {
        <p class="muted">{{ 'diagnosis.comparison.none' | transloco }}</p>
      }
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.comparison.byHeading' | transloco }}</h2>
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col">{{ 'diagnosis.metrics.heading' | transloco }}</th>
                <th scope="col" class="num">{{ 'diagnosis.comparison.items' | transloco }}</th>
                <th scope="col" class="num">{{ 'diagnosis.comparison.before' | transloco }}</th>
                <th scope="col" class="num">{{ 'diagnosis.comparison.now' | transloco }}</th>
                <th scope="col" class="num">
                  {{ 'diagnosis.comparison.averageBefore' | transloco }}
                </th>
                <th scope="col" class="num">{{ 'diagnosis.comparison.averageNow' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.comparison.bar' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (h of c.headings; track h.headingId) {
                <tr>
                  <td>{{ h | dxPair }}</td>
                  <td class="num">{{ h.items }}</td>
                  <td class="num">{{ pct(h.previousAtMastery, h.items) }}%</td>
                  <td class="num">{{ pct(h.atMastery, h.items) }}%</td>
                  <td class="num">{{ h.previousAverage ?? '—' }}</td>
                  <td class="num">{{ h.average ?? '—' }}</td>
                  <td>
                    <div class="bar" role="img" [attr.aria-label]="pct(h.atMastery, h.items) + '%'">
                      <span
                        class="before"
                        [style.inline-size.%]="pct(h.previousAtMastery, h.items)"
                      ></span>
                      <span class="now" [style.inline-size.%]="pct(h.atMastery, h.items)"></span>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'diagnosis.comparison.byMetric' | transloco }}</h2>
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col">{{ 'diagnosis.metrics.metric' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.metrics.heading' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.comparison.before' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.comparison.now' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.comparison.change' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of c.rows; track r.skillId) {
                <tr>
                  <td>{{ r | dxPair }}</td>
                  <td>{{ r | dxPair: 'heading' }}</td>
                  <td>{{ r.previousNumber ?? r.previousScore ?? '—' }}</td>
                  <td>{{ r.number ?? r.score ?? '—' }}</td>
                  <td>{{ 'diagnosis.comparison.trend.' + trend(r) | transloco }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [
    DX_STYLES,
    `
      .bar {
        position: relative;
        block-size: 12px;
        inline-size: 10rem;
        background: var(--color-surface-muted);
        border-radius: 6px;
        overflow: hidden;
      }
      .bar span {
        position: absolute;
        inset-block: 0;
        inset-inline-start: 0;
      }
      .bar .before {
        background: #b8c2cc;
      }
      .bar .now {
        background: var(--color-primary);
        block-size: 6px;
        inset-block-start: 3px;
      }
    `,
  ],
})
export class EvaluationComparisonPage {
  private readonly api = inject(DiagnosisApi);
  readonly id = input.required<string>();
  protected readonly data = signal<EvaluationComparison | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly pct = share;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() =>
        this.api.comparison(id).subscribe({
          next: (c) => this.data.set(c),
          error: (e) => this.error.set(diagnosisErrorKey(e)),
        }),
      );
    });
  }

  protected trend(r: ComparisonRow): 'better' | 'same' | 'worse' | 'unknown' {
    // Rated items compare the 0–10 scores; quantities compare against their target.
    if (r.score !== null && r.previousScore !== null) {
      return r.score > r.previousScore ? 'better' : r.score < r.previousScore ? 'worse' : 'same';
    }
    if (r.atMastery === null || r.previousAtMastery === null) return 'unknown';
    if (r.atMastery && !r.previousAtMastery) return 'better';
    if (!r.atMastery && r.previousAtMastery) return 'worse';
    return 'same';
  }
}
