import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, TextLangDirective } from '@shared';
import { TermItem } from '../data-access/models';
import { DayRangePipe } from './day';

/**
 * The year as a bar with its terms as segments: regular terms on the first lane, supplementary ones on the
 * second, today marked; mirrors in RTL. A list with the dates follows for screen readers.
 */
@Component({
  selector: 'app-term-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DayRangePipe, LocalNamePipe, TextLangDirective],
  template: `
    <div class="timeline" aria-hidden="true">
      @for (lane of lanes(); track $index) {
        <div class="lane">
          @for (t of lane; track t.term.id) {
            <div
              class="segment"
              [class.supplementary]="t.term.kind === 'Supplementary'"
              [style.inset-inline-start.%]="t.start"
              [style.inline-size.%]="t.width"
              [title]="t.term | localName"
            >
              <bdi>{{ t.term | localName }}</bdi>
            </div>
          }
        </div>
      }
      @if (today() !== null) {
        <div class="today" [style.inset-inline-start.%]="today()"></div>
      }
    </div>
    <ul class="sr-list">
      @for (t of terms(); track t.id) {
        <li>
          <bdi>{{ t | localName }}</bdi>: {{ t.startDate | dayRange: t.endDate }} ({{
            'education.terms.kinds.' + t.kind | transloco
          }})
        </li>
      }
    </ul>
  `,
  styles: `
    .timeline {
      position: relative;
      background: var(--color-surface-muted);
      border-radius: 6px;
      padding: 6px 0;
    }
    .lane {
      position: relative;
      block-size: 28px;
      margin-block: 4px;
    }
    .segment {
      position: absolute;
      block-size: 100%;
      background: var(--color-primary);
      color: #fff;
      border-radius: 4px;
      font-size: 12px;
      padding-inline: 6px;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      line-height: 28px;
      box-sizing: border-box;
    }
    .supplementary {
      background: var(--color-gold);
      color: #1b2f6b;
    }
    .today {
      position: absolute;
      inset-block: 0;
      inline-size: 2px;
      background: var(--color-danger);
    }
    .sr-list {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class TermTimeline {
  readonly start = input.required<string>();
  readonly end = input.required<string>();
  readonly terms = input.required<readonly TermItem[]>();

  private readonly span = computed(() => {
    const s = Date.parse(this.start());
    return { s, len: Math.max(1, Date.parse(this.end()) - s) };
  });

  protected readonly lanes = computed(() => {
    const { s, len } = this.span();
    const place = (t: TermItem) => ({
      term: t,
      start: ((Date.parse(t.startDate) - s) / len) * 100,
      width: Math.max(2, ((Date.parse(t.endDate) - Date.parse(t.startDate)) / len) * 100),
    });
    const regular = this.terms()
      .filter((t) => t.kind === 'Regular')
      .map(place);
    const other = this.terms()
      .filter((t) => t.kind !== 'Regular')
      .map(place);
    return other.length ? [regular, other] : [regular];
  });

  protected readonly today = computed(() => {
    const { s, len } = this.span();
    const p = ((Date.now() - s) / len) * 100;
    return p >= 0 && p <= 100 ? p : null;
  });
}
