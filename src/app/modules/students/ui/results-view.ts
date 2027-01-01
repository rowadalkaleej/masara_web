import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, Tag, WaitsDirective, TextLangDirective } from '@shared';
import { ComponentMark, SubjectResult, YearResults } from '../data-access/models';
import { LocalPairPipe } from './student-ui';
import { StatusTag } from './status-tag';

/** Groups a subject's marks by term, in term order. */
export function marksByTerm(s: SubjectResult): { term: number; marks: ComponentMark[] }[] {
  const terms = [...new Set(s.marks.map((m) => m.termSequence))].sort((a, b) => a - b);
  return terms.map((term) => ({ term, marks: s.marks.filter((m) => m.termSequence === term) }));
}

/**
 * A student's results for each year, shaped by each subject's layout (S14): A term averages with credit hours and
 * points, B obtained and weighted marks with the general grade, C a mastery level per term period. Used by staff
 * (all entries, with their status) and by parents (published entries only, S16). Prints like the certificate.
 */
@Component({
  selector: 'app-results-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    TranslocoPipe,
    LocalNamePipe,
    LocalPairPipe,
    Tag,
    StatusTag,
    MatButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @for (y of years(); track y.enrolmentId) {
      <section class="card year">
        <header class="year-head">
          <h3>
            <bdi>{{ y | localPair: 'grade' }}</bdi>
          </h3>
          @if (y.result; as r) {
            <app-status-tag [status]="r.publishedAt ? 'Published' : r.status" />
          }
          <span class="grow"></span>
          @if (showActions()) {
            <button
              matButton="outlined"
              type="button"
              class="no-print"
              [appWaits]="loading()"
              (click)="editYear.emit(y)"
            >
              <mat-icon svgIcon="edit_note" /> {{ 'students.results.yearResult' | transloco }}
            </button>
          }
          <button matButton type="button" class="no-print" (click)="print()">
            <mat-icon svgIcon="print" /> {{ 'students.results.print' | transloco }}
          </button>
        </header>
        @for (layout of layouts(y); track layout) {
          <div class="grid-frame">
            <table class="grid-table">
              <caption>
                {{
                  'students.layouts.' + layout | transloco
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ 'students.results.subject' | transloco }}</th>
                  @if (layout === 'MasteryLevels') {
                    @for (t of y.terms; track t.id) {
                      <th scope="col">
                        <bdi>{{ t | localName }}</bdi>
                      </th>
                    }
                  } @else {
                    @for (t of y.terms; track t.id) {
                      <th scope="col">
                        <bdi>{{ t | localName }}</bdi>
                      </th>
                    }
                    <th scope="col" class="num">{{ 'students.results.mark' | transloco }}</th>
                    @if (layout === 'TermAverages') {
                      <th scope="col" class="num">
                        {{ 'students.results.creditHours' | transloco }}
                      </th>
                      <th scope="col" class="num">{{ 'students.results.points' | transloco }}</th>
                    } @else {
                      <th scope="col" class="num">{{ 'students.results.weight' | transloco }}</th>
                      <th scope="col" class="num">{{ 'students.results.weighted' | transloco }}</th>
                    }
                    <th scope="col">{{ 'students.results.passed' | transloco }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (s of subjectsOf(y, layout); track s.gradeSubjectId) {
                  <tr>
                    <th scope="row">
                      <bdi>{{ s.subjectNameAr }}</bdi><span class="en" dir="ltr"
                        ><bdi>{{ s.subjectNameEn }}</bdi></span
                      >
                    </th>
                    @if (layout === 'MasteryLevels') {
                      @for (t of y.terms; track t.id) {
                        <td>
                          @for (l of levelsIn(s, t.sequence); track l.period) {
                            <span class="level">
                              <bdi>{{
                                l.nameAr
                                  ? ({ nameAr: l.nameAr, nameEn: l.nameEn ?? l.nameAr } | localName)
                                  : '—'
                              }}</bdi>&ngsp;
                              @if (!l.published && showStatus()) {
                                <app-status-tag [status]="l.status" />
                              }
                            </span>
                          } @empty {
                            —
                          }
                        </td>
                      }
                    } @else {
                      @for (t of y.terms; track t.id) {
                        <td>
                          @for (m of marksIn(s, t.sequence); track m.componentId) {
                            <span class="mark" [title]="m | localName">
                              {{
                                m.isAbsent
                                  ? ('students.scores.absent' | transloco)
                                  : m.isExempt
                                    ? ('students.scores.exempt' | transloco)
                                    : (m.mark ?? '—')
                              }}
                              <span class="muted">/{{ m.maxMark }}</span>
                            </span>
                          } @empty {
                            —
                          }
                        </td>
                      }
                      <td class="num">
                        {{ s.mark === null ? '—' : (s.mark | number: '1.0-2') }}
                        <span class="muted">/{{ s.maxMark }}</span>
                      </td>
                      @if (layout === 'TermAverages') {
                        <td class="num">{{ s.creditHours ?? '—' }}</td>
                        <td class="num">
                          {{ s.points === null ? '—' : (s.points | number: '1.0-2') }}
                        </td>
                      } @else {
                        <td class="num">{{ s.weight ?? '—' }}</td>
                        <td class="num">
                          {{ s.weightedMark === null ? '—' : (s.weightedMark | number: '1.0-2') }}
                        </td>
                      }
                      <td>
                        @if (s.passed === true) {
                          <app-tag tone="success">{{
                            'students.results.pass' | transloco
                          }}</app-tag>
                        } @else if (s.passed === false) {
                          <app-tag tone="problem">{{
                            'students.results.fail' | transloco
                          }}</app-tag>
                        } @else {
                          —
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <dl class="totals">
          <dt>{{ 'students.results.average' | transloco }}</dt>
          <dd>{{ num(y.result?.average ?? y.calculated.average) }}</dd>
          <dt>{{ 'students.results.gpa' | transloco }}</dt>
          <dd>{{ num(y.result?.gpa ?? y.calculated.gpa) }}</dd>
          <dt>{{ 'students.results.totalWeighted' | transloco }}</dt>
          <dd>{{ num(y.result?.totalWeighted ?? y.calculated.totalWeighted) }}</dd>
          <dt>{{ 'students.results.generalGrade' | transloco }}</dt>
          <dd>
            @if (y.result?.generalGrade ?? y.calculated.generalGrade; as g) {
              <bdi>{{ g | localName }}</bdi>
            } @else {
              —
            }
          </dd>
          <dt>{{ 'students.results.conduct' | transloco }}</dt>
          <dd>{{ num(y.result?.conductMark ?? null) }}</dd>
          <dt>{{ 'students.results.outcome' | transloco }}</dt>
          <dd>
            {{ y.result?.result ? ('students.outcomes.' + y.result!.result | transloco) : '—' }}
          </dd>
        </dl>
        @if (!y.calculated.complete && showStatus()) {
          <p class="muted">{{ 'students.results.incomplete' | transloco }}</p>
        }
      </section>
    } @empty {
      <p class="muted">{{ 'students.results.none' | transloco }}</p>
    }
  `,
  styles: `
    .year {
      display: grid;
      gap: 12px;
      margin-block-end: 16px;
    }
    .year-head {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .year-head h3 {
      margin: 0;
    }
    .grow {
      flex: 1;
    }
    caption {
      text-align: start;
      font-weight: 600;
      padding: 8px 12px;
    }
    th,
    td {
      border: 1px solid var(--color-border);
      padding: 8px 12px;
      text-align: start;
      vertical-align: top;
    }
    th.num,
    td.num {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .en {
      display: block;
      font-weight: 400;
      font-size: 12px;
      color: var(--color-text-secondary);
    }
    .mark,
    .level {
      display: inline-flex;
      gap: 2px;
      margin-inline-end: 8px;
      align-items: center;
    }
    .totals {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(9rem, max-content) minmax(5rem, 1fr));
      gap: 8px 12px;
      margin: 0;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
    @media print {
      .no-print {
        display: none;
      }
    }
  `,
})
export class ResultsView {
  readonly results = input.required<YearResults[]>();
  /** Staff see entry statuses; parents see only what was published. */
  readonly showStatus = input(true);
  readonly showActions = input(false);
  /** The results are read again: "Year result" waits, because it would open what they were before. */
  readonly loading = input(false);
  readonly editYear = output<YearResults>();

  protected readonly years = computed(() => this.results());

  protected layouts(y: YearResults): string[] {
    return [...new Set(y.subjects.map((s) => s.layout))];
  }

  protected subjectsOf(y: YearResults, layout: string): SubjectResult[] {
    return y.subjects.filter((s) => s.layout === layout);
  }

  protected marksIn(s: SubjectResult, term: number): ComponentMark[] {
    return s.marks.filter((m) => m.termSequence === term);
  }

  protected levelsIn(s: SubjectResult, term: number) {
    return s.levels.filter((l) => l.termSequence === term).sort((a, b) => a.period - b.period);
  }

  protected num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : String(Math.round(v * 100) / 100);
  }

  protected print(): void {
    window.print();
  }
}
