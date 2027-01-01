import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { localText, translationChanges, TextLangDirective, Sentence } from '@shared';
import { GuardianObjectiveStatus } from '../data-access/guardian-models';
import { GuardianReport, ReportSkill, SkillProgress } from '../data-access/report-models';
import { shownResult } from '../data-access/session-values';
import { ReopenedNote } from '../feature-report/reopened-note';
import { reportHeadline } from '../feature-report/report-headline';
import { ReportPeriod } from '../feature-report/report-period';
import { notWorkedOnKey, sessionTexts } from '../feature-report/report-texts';
import { SupervisorSays } from '../feature-report/supervisor-says';
import { IepStudentNamePipe, IepTextPipe } from '../ui/iep-ui';
import { SkillSteps } from '../ui/skill-steps';
import { WideTable } from './wide-table';

/** The sizes of the letters on paper, in points. Everything else on the sheet follows them. */
const SIZES = [11, 10, 9, 8] as const;
/** Between the margins of a sheet (`paper.ts`) there are 263 mm. A little is kept free, because paper is not laid out like a screen. */
const SHEET_HEIGHT = 0.97 * 263 * (96 / 25.4);
/** As in the letter: what the child can do, what is worked on, and the others. */
const ORDER: readonly GuardianObjectiveStatus[] = [
  'Mastered',
  'InProgress',
  'NotStarted',
  'Stopped',
];

/**
 * A progress report on one A4 sheet, for the family: the letter without its charts, with a small table of the skills. It has nothing
 * that the letter does not have. When there is much to say the letters get smaller, and when it still does not fit there is a second
 * sheet, with the head of the table again.
 */
@Component({
  selector: 'app-printed-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepStudentNamePipe,
    IepTextPipe,
    ReopenedNote,
    ReportPeriod,
    SkillSteps,
    SupervisorSays,
    TranslocoPipe,
    WideTable,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let r = report();
    @let c = r.content;
    <section class="card">
      <div #sheet class="sheet">
        <p class="school">{{ 'app.school' | transloco }}</p>
        <p class="what">
          {{ 'iep.report.kinds.' + r.kind | transloco }} ·
          <bdi>{{ c.student | iepStudentName }}</bdi>
        </p>
        @if (r.iepReopenedOn; as on) {
          <app-reopened-note [on]="on" [newOneComes]="r.newFinalReportComes" />
        }
        <h2><app-sentence [text]="headline()" /></h2>
        <app-report-period [content]="c" [about]="r" />
        @if (c.message; as message) {
          <app-supervisor-says [text]="message" [supervisor]="r.supervisor" />
        }
        @if (skills().length) {
          @let isFinal = r.kind === 'Final';
          <app-wide-table [name]="'iep.report.print.skills' | transloco">
            <table [attr.aria-label]="'iep.report.print.skills' | transloco">
              <thead>
                <tr>
                  <th scope="col">{{ 'iep.report.print.skill' | transloco }}</th>
                  @if (hasNumbers()) {
                    <th scope="col" class="number">
                      {{
                        (isFinal ? 'iep.report.final.start' : 'iep.report.numbers.start')
                          | transloco
                      }}
                    </th>
                    <th scope="col" class="number">
                      {{
                        (isFinal ? 'iep.report.final.result' : 'iep.report.numbers.now') | transloco
                      }}
                    </th>
                    <th scope="col" class="number">
                      {{ 'iep.report.numbers.target' | transloco }}
                    </th>
                  }
                  <th scope="col">{{ 'iep.report.print.status' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (s of skills(); track $index) {
                  <tr>
                    <th scope="row">
                      <bdi>{{ s.skill.name | iepText }}</bdi>
                    </th>
                    @if (hasNumbers()) {
                      @for (n of s.numbers; track $index) {
                        <td class="number">
                          <bdi [attr.dir]="n.dir">{{ n.text }}</bdi>
                        </td>
                      }
                    }
                    <td>
                      @if (s.skill.progress; as progress) {
                        <app-skill-steps [progress]="progress" />
                      } @else {
                        {{ s.statusKey | transloco }}
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </app-wide-table>
        }
        @if (sessions(); as line) {
          <p class="sessions"><app-sentence [text]="line" /></p>
        }
        @if (c.atHome?.length) {
          <div class="home">
            <h3>{{ 'iep.report.atHome.' + (c.student.gender ?? 'Unknown') | transloco }}</h3>
            <ul>
              @for (a of c.atHome; track $index) {
                <li>
                  <bdi>{{ a.instruction | iepText }}</bdi>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    /* All sizes follow the letters, so that one number makes the whole sheet smaller. */
    .sheet {
      font-size: 14px;
      line-height: 1.4;
      overflow-wrap: anywhere;
      --by-size: 0.9em;
      --step-inline-size: 1.1em;
      --step-block-size: 0.55em;
      --step-gap: 0.2em;
    }
    /* As wide as the paper between its margins, for a moment, to see how high it gets. */
    .sheet.measured {
      position: absolute;
      visibility: hidden;
      inline-size: 186mm;
      font-size: var(--paper-size);
    }
    p,
    h2,
    h3,
    ul {
      margin: 0;
    }
    .school {
      font-weight: 700;
    }
    h2 {
      margin-block-start: 0.4em;
      font-size: 1.5em;
      line-height: 1.3;
    }
    h3 {
      font-size: 1.1em;
      line-height: 1.4;
    }
    app-reopened-note {
      margin-block-start: 0.8em;
      padding: 0.5em 0.8em;
    }
    app-supervisor-says,
    app-wide-table,
    .sessions,
    .home {
      display: block;
      margin-block-start: 0.8em;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.25em 0.5em;
      border-block-end: 1px solid var(--color-border-strong);
      text-align: start;
      vertical-align: baseline;
      font-variant-numeric: tabular-nums;
      /* On a phone the table moves sideways, and no column gets as narrow as a letter. */
      overflow-wrap: normal;
    }
    .number {
      text-align: end;
    }
    thead th {
      white-space: nowrap;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    tbody th {
      min-inline-size: 10em;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    app-skill-steps {
      flex-wrap: nowrap;
      gap: 0.5em;
    }
    .home ul {
      padding-inline-start: 1.4em;
    }
    @media print {
      .sheet {
        font-size: var(--paper-size, 11pt);
        print-color-adjust: exact;
      }
      th,
      td {
        border-color: #000;
      }
      thead {
        display: table-header-group;
      }
      tr,
      .home li,
      app-reopened-note {
        break-inside: avoid;
      }
      h2,
      h3 {
        break-after: avoid;
      }
    }
  `,
})
export class PrintedReport {
  private readonly document = inject(DOCUMENT);
  private readonly headlineOf = reportHeadline();
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly sessionsOf = sessionTexts();
  private readonly translations = translationChanges();

  readonly report = input.required<GuardianReport>();
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  protected readonly headline = computed(() => {
    this.translations();
    return this.headlineOf(this.report().content, this.report().kind);
  });

  protected readonly skills = computed(() => {
    const skills = this.report().content.skills ?? [];
    return ORDER.flatMap((status) => skills.filter((skill) => skill.status === status)).map(
      (skill) => ({ skill, numbers: this.numbersOf(skill), statusKey: this.statusKey(skill) }),
    );
  });
  /** The guardians are shown the progress. Without it the table has no columns for it. */
  protected readonly hasNumbers = computed(() => this.skills().some(({ skill }) => skill.progress));

  protected readonly sessions = computed(() => {
    this.translations();
    const comma = this.language.code() === 'ar' ? '، ' : ', ';
    return this.sessionsOf(this.report().content.sessions)
      .map(({ text, reasons }) => (reasons.length ? `${text} (${reasons.join(comma)})` : text))
      .join(' · ');
  });

  constructor() {
    effect(() => {
      this.report();
      this.translations();
      afterNextRender(() => this.fit(), { injector: this.injector });
    });
    // Letters of another font have another width.
    void this.document.fonts?.ready.then(() => this.fit());
  }

  /** Finds the largest letters with which all of it is on one sheet, or else on two. */
  fit(): void {
    const sheet = this.sheet()?.nativeElement;
    // The font can be there before the page is.
    if (!sheet) return;
    sheet.classList.add('measured');
    const sizes = SIZES.map((size) => {
      sheet.style.setProperty('--paper-size', `${size}pt`);
      return { size, height: sheet.offsetHeight };
    });
    sheet.classList.remove('measured');
    const onSheets = (n: number) => sizes.find(({ height }) => height <= n * SHEET_HEIGHT)?.size;
    sheet.style.setProperty('--paper-size', `${onSheets(1) ?? onSheets(2) ?? SIZES.at(-1)}pt`);
  }

  private statusKey({ status }: ReportSkill): string {
    if (status === 'Mastered') return 'iep.report.words.Mastered';
    if (status === 'InProgress') return 'iep.report.print.InProgress';
    return notWorkedOnKey(status, this.report().kind);
  }

  /** The start, the result now and the target. */
  private numbersOf({ progress }: ReportSkill) {
    return [progress?.start?.value, progress?.now?.value, progress?.target].map((value) =>
      progress && value !== null && value !== undefined
        ? this.inUnit(value, progress)
        : { text: '—', dir: null },
    );
  }

  private inUnit(value: number, { measurementType, unit }: SkillProgress) {
    const shown = shownResult(value, measurementType);
    if (measurementType === 'PercentCorrect') return { text: `${shown}%`, dir: 'ltr' };
    if (measurementType === 'Rating') return { text: `${shown} / 10`, dir: 'ltr' };
    return { text: `${shown} ${localText(this.language.code(), unit)}`.trim(), dir: null };
  }
}
