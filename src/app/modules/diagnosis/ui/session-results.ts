import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, localText, TextLangDirective } from '@shared';
import { LinkedSessionResults } from '../data-access/section-models';
import { HIGHEST_RATING } from './earlier-result';
import { wholePercent } from './section-ui';

/** What the last sessions gave for the objective that is linked to a skill item. Only to read: the rating is up to who fills the section. */
@Component({
  selector: 'app-session-results',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, TranslocoPipe, TextLangDirective],
  template: `
    @let l = linked();
    {{ 'diagnosis.sections.items.sessionResults' | transloco }}: <bdi>{{ performance() }}</bdi>
    <ul>
      @for (r of l.results; track $index) {
        <li>
          <bdi>{{ r.date | appDate }}</bdi>:
          @switch (l.measurementType) {
            @case ('Rating') {
              <bdi dir="ltr">{{ r.value }} / {{ highestRating }}</bdi>
            }
            @case ('PercentCorrect') {
              <bdi dir="ltr">{{ whole(r.value) }}</bdi>
            }
            @default {
              <bdi dir="ltr">{{ r.value }}</bdi>&ngsp;<bdi>{{ unit() }}</bdi>
            }
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class SessionResultsText {
  private readonly language = inject(LanguageService);

  readonly linked = input.required<LinkedSessionResults>();
  protected readonly performance = computed(() => {
    const { performanceAr: ar, performanceEn: en } = this.linked();
    return localText(this.language.code(), { ar, en });
  });
  protected readonly unit = computed(() => localText(this.language.code(), this.linked().unit));
  protected readonly highestRating = HIGHEST_RATING;
  protected readonly whole = wholePercent;
}
