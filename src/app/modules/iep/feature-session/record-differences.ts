import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { appDateText, localText, unitText, TextLangDirective } from '@shared';
import { SessionObjective } from '../data-access/session-models';
import {
  RecordDetail,
  RecordOnPage,
  differences,
  looksSame,
  sameResult,
} from '../data-access/session-values';
import { IEP_STYLES, isolated } from '../ui/iep-ui';
import { ResultText } from '../ui/result-text';

/** A record whose values are shown, and what they are called. */
export interface RecordSide {
  labelKey: string;
  record: RecordOnPage;
}

/** What was recorded beside what the change makes of it. */
export const beforeAndAfter = (before: RecordOnPage, after: RecordOnPage): RecordSide[] => [
  { labelKey: 'iep.record.change.before', record: before },
  { labelKey: 'iep.record.change.after', record: after },
];

/** Where one record says something else than another, each time with the values of the given sides beside each other. */
@Component({
  selector: 'app-record-differences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResultText, TranslocoPipe, TextLangDirective],
  template: `
    <ul>
      @for (row of rows(); track row.id) {
        <li>
          <span class="name">
            @if (row.isWritten) {
              <bdi>{{ row.name }}</bdi>
            } @else {
              {{ row.name | transloco }}
            }
          </span>
          <dl>
            @for (side of row.sides; track side.labelKey) {
              <div>
                <dt>{{ side.labelKey | transloco }}</dt>
                <dd>
                  @if (row.objective; as o) {
                    <app-result-text [value]="side.record.results[o.objectiveId]" [objective]="o" />
                  } @else {
                    <span class="text"
                      ><bdi>{{ side.text }}</bdi></span
                    >
                  }
                </dd>
              </div>
            }
          </dl>
        </li>
      }
    </ul>
  `,
  styles: [
    IEP_STYLES,
    `
      ul {
        display: grid;
        gap: 8px;
        list-style: none;
        margin: 8px 0;
        padding: 0;
      }
      dl {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
        gap: 4px 12px;
        margin: 4px 0 0;
      }
      .name {
        font-weight: 700;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class RecordDifferences {
  private readonly dateText = appDateText();
  private readonly language = inject(LanguageService);

  readonly page = input.required<RecordOnPage>();
  readonly other = input.required<RecordOnPage>();
  /** To name the objectives. */
  readonly board =
    input.required<readonly Pick<SessionObjective, 'objectiveId' | 'performance' | 'unit'>[]>();
  readonly sides = input.required<readonly RecordSide[]>();
  /** Whether a help given or a note counts that waits for a result. It is never sent. */
  readonly withLoose = input(true);

  protected readonly rows = computed(() => {
    const lang = this.language.code();
    const { details, objectives, questions } = differences(
      this.page(),
      this.other(),
      this.withLoose() ? looksSame : sameResult,
    );
    const records = this.sides();
    const byId = new Map(this.board().map((o) => [o.objectiveId, o]));
    return [
      ...objectives.flatMap((id) => {
        const objective = byId.get(id);
        if (!objective) return [];
        const sides = records.map((r) => ({ ...r, text: '' }));
        const name = localText(lang, objective.performance);
        return [{ id, name, isWritten: true, objective, sides }];
      }),
      ...questions.map((id) => ({
        id,
        name: localText(lang, (this.page().answers[id] ?? this.other().answers[id]).question),
        isWritten: true,
        objective: null,
        sides: records.map((r) => ({ ...r, text: r.record.answers[id]?.text || '—' })),
      })),
      ...details.map((key) => ({
        id: key,
        name: `iep.record.${key}`,
        isWritten: false,
        objective: null,
        sides: records.map((r) => ({ ...r, text: this.detailText(key, r.record, lang) })),
      })),
    ];
  });

  private detailText(key: RecordDetail, record: RecordOnPage, lang: string): string {
    const value = record[key];
    if (value === null || value === '') return '—';
    if (key === 'heldDate') return isolated(this.dateText(String(value)));
    return key === 'actualMinutes' ? unitText(Number(value), 'minute', lang) : String(value);
  }
}
