import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective, LocalNamePipe } from '@shared';
import {
  IepCalendar,
  IepSessionServiceRow,
  IepWeek,
  IepWeekRow,
} from '../data-access/print-models';
import { IepTextPipe } from '../ui/iep-ui';
import { WideTable } from './wide-table';

/** What the Ministry's calendar has. A longer IEP goes on in another table below. */
const WEEKS_IN_BLOCK = 20;
/** Of the names of what is worked on, in percent of the first table. */
const NAME_WIDTH = 20;

/** What a week is for a row. Each has a sign of its own: a printer can have no colour, and paper no backgrounds. */
const SIGNS = { afterEnd: '×', noSchool: '–', worked: '●', none: '' } as const;
type Mark = keyof typeof SIGNS;

function markOf(week: IepWeek, { firstWeek, lastWeek }: IepWeekRow): Mark {
  if (!week.isInIep) return 'afterEnd';
  if (!week.schoolDays) return 'noSchool';
  const isWorked =
    firstWeek !== null && lastWeek !== null && firstWeek <= week.number && week.number <= lastWeek;
  return isWorked ? 'worked' : 'none';
}

/** A row as it stands in one table. Only a session service has numbers. */
type Row = IepWeekRow & Partial<Pick<IepSessionServiceRow, 'sessions'>>;

/** The Ministry's calendar of weeks: the weeks are the columns, and what is worked on is the rows. */
@Component({
  selector: 'app-iep-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalNamePipe, TranslocoPipe, AppDatePipe, IepTextPipe, WideTable, TextLangDirective],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'iep.print.calendar.title' | transloco }}</h2>
      <p>
        @if (hasNumbers()) {
          <span class="legend">
            <strong aria-hidden="true">1, 2, 3…</strong>
            {{ 'iep.print.calendar.marks.sessions' | transloco }}
          </span>
        }
        @for (mark of legend; track mark) {
          <span class="legend">
            <strong aria-hidden="true">{{ signs[mark] }}</strong>
            {{ 'iep.print.calendar.marks.' + mark | transloco }}
          </span>
        }
      </p>
      @if (calendar().isCut) {
        <p>
          <strong>{{
            'iep.print.calendar.isCut' | transloco: { n: calendar().weeks.length }
          }}</strong>
        </p>
      }
      @for (block of blocks(); track block.first) {
        <app-wide-table
          [name]="'iep.print.calendar.weeks' | transloco: { first: block.first, last: block.last }"
        >
          <table [style.--of-first]="block.width / 100">
            <caption>
              {{
                'iep.print.calendar.weeks' | transloco: { first: block.first, last: block.last }
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col" [style.inline-size.%]="block.nameWidth">
                  {{ 'iep.print.calendar.week' | transloco }}
                </th>
                @for (w of block.weeks; track w.number) {
                  <th scope="col" class="week">
                    <span class="number">{{ w.number }}</span>&ngsp;
                    <bdi class="day">{{ w.startDate | appDate }}</bdi>
                  </th>
                }
              </tr>
            </thead>
            @for (g of block.groups; track g.key) {
              <tbody>
                <tr>
                  <th class="group" scope="rowgroup" [attr.colspan]="block.weeks.length + 1">
                    {{ 'iep.print.calendar.groups.' + g.key | transloco }}
                  </th>
                </tr>
                @for (row of g.rows; track row.id) {
                  <tr>
                    <th scope="row">
                      <bdi>{{ row.name | iepText }}</bdi>
                    </th>
                    @for (mark of row.marks; track $index) {
                      @let n = row.numbers[$index];
                      <td [attr.data-mark]="n ? 'sessions' : mark">
                        <span aria-hidden="true">{{ n || signs[mark] }}</span>
                        @if (n) {
                          <span class="cdk-visually-hidden">{{
                            'iep.print.calendar.sessions' | transloco: { n }
                          }}</span>
                        } @else if (mark !== 'none') {
                          <span class="cdk-visually-hidden">{{
                            'iep.print.calendar.marks.' + mark | transloco
                          }}</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            }
          </table>
        </app-wide-table>
        @if (block.daysOff.length) {
          <ul>
            @for (w of block.daysOff; track w.number) {
              <li>
                {{ 'iep.print.calendar.daysOff' | transloco: { n: w.number } }}
                @for (off of w.daysOff; track $index) {
                  <bdi>{{ off | localName }}</bdi>{{ $last ? '' : ' · ' }}
                }
              </li>
            }
          </ul>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0 0 8px;
    }
    .legend {
      display: inline-block;
      margin-inline-end: 16px;
    }
    app-wide-table {
      margin-block-start: 12px;
    }
    /* A shorter table is narrower, so that a week is as wide in each. */
    table {
      inline-size: calc(100% * var(--of-first));
      min-inline-size: calc(60rem * var(--of-first));
      border-collapse: collapse;
      table-layout: fixed;
    }
    caption {
      padding-block-end: 4px;
      text-align: start;
      font-weight: 700;
    }
    th,
    td {
      padding: 4px;
      border: 1px solid #000;
      text-align: start;
      vertical-align: middle;
      overflow-wrap: anywhere;
    }
    /* Centred, as in the form of the Ministry. */
    .week,
    td {
      text-align: center;
    }
    .number {
      display: block;
      font-weight: 700;
    }
    /* Twenty whole dates fit on a sheet only when they stand upright. */
    .day {
      writing-mode: vertical-rl;
      font-size: 12px;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    tbody th {
      font-weight: 400;
    }
    .group {
      font-weight: 700;
    }
    ul {
      margin: 8px 0 0;
      padding-inline-start: 16px;
    }
    @media print {
      /* A sheet on its side, which the page that prints it describes. */
      :host {
        page: iep-calendar;
      }
      table {
        min-inline-size: 0;
        font-size: 9pt;
      }
      .day {
        font-size: 8pt;
      }
      thead {
        display: table-header-group;
      }
      tr {
        break-inside: avoid;
      }
      caption,
      .group {
        break-after: avoid;
      }
    }
  `,
})
export class IepCalendarView {
  readonly calendar = input.required<IepCalendar>();

  protected readonly signs = SIGNS;
  protected readonly legend = ['worked', 'noSchool', 'afterEnd'] as const;
  /** The number of sessions stands in place of the mark. Without any day there is nothing to explain. */
  protected readonly hasNumbers = computed(() =>
    this.calendar().sessionServices.some((s) => s.sessions.some((n) => n > 0)),
  );

  protected readonly blocks = computed(() => {
    const { weeks, objectives, sessionServices, supportServices } = this.calendar();
    const groups: { key: string; rows: readonly Row[] }[] = [
      { key: 'objectives', rows: objectives },
      { key: 'sessionServices', rows: sessionServices },
      { key: 'supportServices', rows: supportServices },
    ];
    const shownGroups = groups.filter(({ rows }) => rows.length);
    const count = Math.ceil(weeks.length / WEEKS_IN_BLOCK);
    return Array.from({ length: count }, (_, i) => {
      const ofBlock = weeks.slice(i * WEEKS_IN_BLOCK, (i + 1) * WEEKS_IN_BLOCK);
      const inFirst = Math.min(weeks.length, WEEKS_IN_BLOCK);
      const width = NAME_WIDTH + (100 - NAME_WIDTH) * (ofBlock.length / inFirst);
      return {
        width,
        nameWidth: (NAME_WIDTH / width) * 100,
        first: ofBlock[0].number,
        last: ofBlock[ofBlock.length - 1].number,
        weeks: ofBlock,
        daysOff: ofBlock.filter((w) => w.isInIep && w.daysOff.length),
        groups: shownGroups.map(({ key, rows }) => ({
          key,
          rows: rows.map((row) => ({
            ...row,
            marks: ofBlock.map((w) => markOf(w, row)),
            numbers: (row.sessions ?? []).slice(i * WEEKS_IN_BLOCK, (i + 1) * WEEKS_IN_BLOCK),
          })),
        })),
      };
    });
  });
}
