import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  untracked,
} from '@angular/core';
import { MatDialogConfig } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone, TextLangDirective, LocalPairPipe } from '@shared';
import { ScheduleDay, ScheduleState } from '../data-access/class-schedule-models';
import { IepDayPipe } from '../ui/day-text';

/** Why a session cannot stand somewhere, in few words (`why`) and in a sentence (`problems`). */
const REASONS: Readonly<Record<string, string>> = {
  'iep.sessions.day_past': 'past',
  'iep.sessions.day_after_end': 'iepOver',
  'iep.sessions.no_school_day': 'noSchool',
  'iep.sessions.day_off': 'dayOff',
  'iep.sessions.teacher_absent': 'absent',
  'iep.sessions.teacher_full': 'teacherFull',
  'iep.sessions.student_full': 'studentFull',
  'iep.sessions.room_full': 'roomFull',
  'iep.sessions.room_not_offered': 'roomGone',
  'iep.sessions.not_planned': 'notPlanned',
};
const NOT_OF_A_DAY = new Set(['roomFull', 'roomGone', 'notPlanned']);

/** Under a day that cannot be chosen. A Room or a status is no reason there. */
export function whyKey(code: string): string {
  const reason = REASONS[code] ?? 'other';
  return `iep.classSchedule.why.${NOT_OF_A_DAY.has(reason) ? 'other' : reason}`;
}
/** Of a place that holds no more. The API gives its code alone, so the sentence has no name or date in it. */
export const problemKey = (code: string): string =>
  `iep.classSchedule.problems.${REASONS[code] ?? 'other'}`;

/** The ids by which the focus finds its way back. */
export const sessionId = (id: string): string => `session-${id}`;
export const cellId = (studentId: string, day: string): string => `cell-${studentId}-${day}`;

/** A session can get this day, as far as the day itself goes. */
export const isOpenDay = (day: ScheduleDay): boolean =>
  day.isSchoolDay && !day.dayOffNameAr && !day.isPast;

export const SCHEDULE_DIALOG = {
  width: '36rem',
  maxWidth: 'calc(100vw - 32px)',
  // The page puts it where the session is now.
  restoreFocus: false,
} satisfies MatDialogConfig;

const TONES: Record<ScheduleState, TagTone> = {
  None: 'neutral',
  Draft: 'neutral',
  Approved: 'success',
};

/** Where the Class Schedule of a week stands, as a label. */
@Component({
  selector: 'app-schedule-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'iep.classSchedule.states.' + state() | transloco
  }}</app-tag>`,
})
export class ScheduleStateTag {
  readonly state = input.required<ScheduleState>();
  protected readonly tone = computed(() => TONES[this.state()]);
}

/** The head of the column of a day. It says once why nothing can be placed there. */
@Component({
  selector: 'app-schedule-day-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalPairPipe, IepDayPipe, TranslocoPipe, TextLangDirective],
  template: `
    @let d = day();
    <span>{{ d.date | iepDay: 'dayOfWeek' }}</span>
    <span class="date">{{ d.date | iepDay: 'shortDay' }}</span>
    @if (d.dayOffNameAr) {
      <span class="note"
        >{{ 'iep.sessions.week.dayOff' | transloco }}:
        <bdi>{{ d | localPair: 'dayOff' }}</bdi></span
      >
    } @else if (!d.isSchoolDay) {
      <span class="note">{{ 'iep.classSchedule.why.noSchool' | transloco }}</span>
    } @else if (d.isPast) {
      <span class="note">{{ 'iep.classSchedule.past' | transloco }}</span>
    }
  `,
  styles: `
    :host {
      display: grid;
      overflow-wrap: anywhere;
    }
    .date,
    .note {
      font-size: 12px;
      line-height: 18px;
      font-weight: 400;
    }
  `,
})
export class ScheduleDayHead {
  readonly day = input.required<ScheduleDay>();
}

/**
 * On the frame of the table of a week or a month: where the days do not fit, it opens on today, beside the names. Without today it opens
 * on its first day. One that is only read again stays where the person has scrolled to.
 */
@Directive({ selector: '[appOpensOnToday]' })
export class OpensOnToday {
  private readonly frame = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** One for each column. */
  readonly days = input.required<readonly { date: string }[]>();
  readonly today = input.required<string>({ alias: 'appOpensOnToday' });
  private readonly firstDay = computed(() => this.days()[0]?.date);

  constructor() {
    afterRenderEffect(() => {
      if (this.firstDay()) untracked(() => this.toToday());
    });
  }

  private toToday(): void {
    const [names, ...heads] = this.frame.querySelectorAll('thead th');
    const at = this.days().findIndex(({ date }) => date === this.today());
    const day = heads[Math.max(at, 0)];
    if (!day) return;
    // The names stay at the start, over the days that were scrolled away.
    const [a, b] = [names.getBoundingClientRect(), day.getBoundingClientRect()];
    const isRtl = getComputedStyle(this.frame).direction === 'rtl';
    this.frame.scrollLeft += isRtl ? b.right - a.left : b.left - a.right;
  }
}

/** The week as a table: one row for each student or teacher, and the days beside it. It scrolls by itself, so the page never does. */
export const SCHEDULE_TABLE_STYLES = `
  :host {
    display: block;
    min-inline-size: 0;
  }
  .scroll {
    position: relative;
    overflow-x: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }
  table {
    inline-size: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }
  th,
  td {
    inline-size: 7.5rem;
    padding: 4px;
    text-align: start;
    vertical-align: top;
  }
  tbody > tr > * {
    border-block-start: 1px solid var(--color-border);
  }
  th {
    padding: 8px 12px;
    font-weight: 500;
  }
  thead th {
    background: var(--color-primary);
    color: #fff;
    font-size: 13px;
    line-height: 20px;
  }
  th:first-child {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
    inline-size: 14rem;
    border-inline-end: 1px solid var(--color-border);
    overflow-wrap: anywhere;
  }
  tbody th {
    background: var(--color-surface);
  }
  td.closed {
    background: var(--color-surface-muted);
  }
  button {
    font: inherit;
    cursor: pointer;
  }
  @media (max-width: 760px) {
    th,
    td {
      inline-size: 6.5rem;
    }
    th:first-child {
      inline-size: 8rem;
      padding-inline: 8px;
    }
  }
`;

/** What the classes of `coloursOf` stand for. */
export const SERVICE_COLOURS = `
  .service-1 {
    background: var(--service-1-bg);
    color: var(--service-1-text);
  }
  .service-2 {
    background: var(--service-2-bg);
    color: var(--service-2-text);
  }
  .service-3 {
    background: var(--service-3-bg);
    color: var(--service-3-text);
  }
  .service-4 {
    background: var(--service-4-bg);
    color: var(--service-4-text);
  }
  .service-5 {
    background: var(--service-5-bg);
    color: var(--service-5-text);
  }
  .service-6 {
    background: var(--service-6-bg);
    color: var(--service-6-text);
  }
  .service-7 {
    background: var(--service-7-bg);
    color: var(--service-7-text);
  }
  .service-8 {
    background: var(--service-8-bg);
    color: var(--service-8-text);
  }
`;
