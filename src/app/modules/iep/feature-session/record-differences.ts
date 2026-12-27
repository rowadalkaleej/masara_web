import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { appDateText, localText, unitText } from '@shared';
import { SessionObjective } from '../data-access/session-models';
import { RecordDetail, RecordOnPage, differences, looksSame } from '../data-access/session-values';
import { IEP_STYLES, isolated } from '../ui/iep-ui';
import { ResultText } from '../ui/result-text';

/** Where the record on the page says something else than another one, each with its value here and, when it is asked for, there. */
@Component({
  selector: 'app-record-differences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResultText, TranslocoPipe],
  template: `
    <ul>
      @for (row of rows(); track row.id) {
        <li>
          <span class="name">
            @if (row.objective) {
              <bdi>{{ row.name }}</bdi>
            } @else {
              {{ row.name | transloco }}
            }
          </span>
          <dl class="fields">
            @for (side of row.sides; track side.key) {
              <dt>{{ 'iep.record.conflict.' + side.key | transloco }}</dt>
              <dd>
                @if (row.objective; as o) {
                  <app-result-text [value]="side.record.results[o.objectiveId]" [objective]="o" />
                } @else {
                  <span class="text"
                    ><bdi>{{ side.text }}</bdi></span
                  >
                }
              </dd>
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
  readonly board = input.required<readonly SessionObjective[]>();
  /** Without it only what the page has is said. */
  readonly showsOther = input(true);

  protected readonly rows = computed(() => {
    const lang = this.language.code();
    const { details, objectives } = differences(this.page(), this.other(), looksSame);
    const records = [
      { key: 'here', record: this.page() },
      ...(this.showsOther() ? [{ key: 'there', record: this.other() }] : []),
    ];
    const byId = new Map(this.board().map((o) => [o.objectiveId, o]));
    return [
      ...objectives.flatMap((id) => {
        const objective = byId.get(id);
        if (!objective) return [];
        const sides = records.map((r) => ({ ...r, text: '' }));
        return [{ id, name: localText(lang, objective.performance), objective, sides }];
      }),
      ...details.map((key) => ({
        id: key,
        name: `iep.record.${key}`,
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
