import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  inject,
  input,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  Tag,
  TagTone,
  Translate,
  appDateText,
  listText,
  localName,
  unitText,
  Sentence,
} from '@shared';
import {
  DayRefusal,
  IepSession,
  SessionGap,
  SessionNotHeld,
  SessionStatus,
} from '../data-access/session-models';
import { IepIsolatedPipe, IepPersonPipe, isolated } from './iep-ui';

/** "Session 3 of 24". One that was recorded keeps its number when the total goes below it: then it has the number alone. */
export function sessionName(
  { number, total }: Pick<IepSession, 'number' | 'total'>,
  t: Translate,
): string {
  return total === null || number > total
    ? t('iep.sessions.numberAlone', { number })
    : t('iep.sessions.number', { number, total });
}

/** `{{ session | iepSessionName }}` */
@Pipe({ name: 'iepSessionName', pure: false })
export class IepSessionNamePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);
  transform(session: Pick<IepSession, 'number' | 'total'>): string {
    return sessionName(session, (key, params) => this.transloco.translate(key, params));
  }
}

/** Since when a session is open: the time alone when it was today. Call it in an injection context. */
export function sinceText(): (at: string | null) => string {
  const dateText = appDateText();
  return (at) => {
    const isToday = at && dateText(at) === dateText(new Date().toISOString());
    return dateText(at, isToday ? 'time' : 'datetime');
  };
}

/**
 * What the text of a refusal has in it: the name of the day off or of the Room, or the last day that is possible. Call it in an
 * injection context.
 */
export function refusalParams(): (refusal: Pick<DayRefusal, 'args'>) => Record<string, string> {
  const dateText = appDateText();
  const language = inject(LanguageService);
  const text = (args: DayRefusal['args'], name: string) => (args?.[name] as string) ?? '';
  return ({ args }) => ({
    lastDay: isolated(dateText((args?.['lastDay'] as string) ?? null)),
    name: isolated(
      localName(language.code(), text(args, 'dayOffNameAr'), text(args, 'dayOffNameEn')),
    ),
    room: isolated(text(args, 'roomName')),
  });
}

/** `{{ refusal.key | transloco: (refusal | iepRefusalParams) }}` */
@Pipe({ name: 'iepRefusalParams', pure: false })
export class IepRefusalParamsPipe implements PipeTransform {
  private readonly params = refusalParams();
  transform(refusal: Pick<DayRefusal, 'args'>): Record<string, string> {
    return this.params(refusal);
  }
}

const TONES: Record<SessionStatus, TagTone> = {
  Planned: 'information',
  Draft: 'neutral',
  Incomplete: 'waiting',
  Complete: 'success',
  NotHeld: 'neutral',
};

/** The status of a session as a coloured tag. */
@Component({
  selector: 'app-session-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{
    'iep.sessions.statuses.' + status() | transloco
  }}</app-tag>`,
})
export class SessionStatusTag {
  readonly status = input.required<SessionStatus>();
  protected readonly tone = computed(() => TONES[this.status()]);
}

/** What matters most about a session beside its status, or null. */
type Mark =
  'notHeld' | 'unfinished' | 'needsRecording' | 'waitingChange' | 'enteredLate' | 'substitute';

/** The marks that are a label, as on the page of the session. Gold is for what somebody has to do. */
const LABELS: Partial<Record<Mark, TagTone>> = {
  needsRecording: 'waiting',
  waitingChange: 'waiting',
  enteredLate: 'neutral',
};

/** One at most, so that a row stays calm: first what became of it, then what somebody has to do, then what there is to know. */
export function markOf(s: IepSession): Mark | null {
  if (s.notHeld) return 'notHeld';
  if (s.isUnfinished) return 'unfinished';
  if (s.needsRecording) return 'needsRecording';
  if (s.hasWaitingChange) return 'waitingChange';
  if (s.isEnteredLate) return 'enteredLate';
  return s.substitute ? 'substitute' : null;
}

/** Of a list of sessions: the status of one that is not Planned, and the one mark that matters most. */
@Component({
  selector: 'app-session-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepIsolatedPipe, IepPersonPipe, SessionStatusTag, Tag, TranslocoPipe, Sentence],
  template: `
    @let s = session();
    @if (s.status !== 'Planned') {
      <app-session-status [status]="s.status" />
    }
    @switch (mark()) {
      @case ('notHeld') {
        <span class="mark">{{ notHeldKey(s.notHeld!) | transloco }}</span>
      }
      @case ('substitute') {
        <span class="mark"
          ><app-sentence
            key="iep.sessions.marks.substitute"
            [params]="{ name: (s.substitute | iepPerson | iepIsolated) }"
        /></span>
      }
      @default {
        @if (mark(); as key) {
          @if (labels[key]; as tone) {
            <app-tag [tone]="tone">{{ 'iep.sessions.marks.' + key | transloco }}</app-tag>
          } @else {
            <span class="mark">{{ 'iep.sessions.marks.' + key | transloco }}</span>
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
    :host:empty {
      display: none;
    }
    .mark {
      font-weight: 500;
      color: var(--color-text-secondary);
      overflow-wrap: anywhere;
    }
  `,
})
export class SessionMark {
  readonly session = input.required<IepSession>();
  protected readonly mark = computed(() => markOf(this.session()));
  protected readonly notHeldKey = notHeldKey;
  protected readonly labels = LABELS;
}

/** Among the caller's own sessions: in place of whom they hold one as a substitute. */
@Component({
  selector: 'app-in-place-of',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepIsolatedPipe, IepPersonPipe, Sentence],
  template: `
    @let s = session();
    @if (s.substitute) {
      <app-sentence
        key="iep.sessions.inPlaceOf"
        [params]="{ name: (s.provider | iepPerson | iepIsolated) }"
      />
    }
  `,
  styles: ':host:empty { display: none; }',
})
export class InPlaceOf {
  readonly session = input.required<IepSession>();
}

/** The text of why a session was not held. */
export const notHeldKey = ({ reason }: Pick<SessionNotHeld, 'reason'>): string =>
  `iep.sessions.notHeld.${reason}`;

/** `{{ session.missing | iepGaps }}`: "a result and the minutes". */
@Pipe({ name: 'iepGaps', pure: false })
export class IepGapsPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform(gaps: readonly SessionGap[]): string {
    return listText(
      gaps.map((gap) => this.transloco.translate(`iep.record.gaps.${gap}`)),
      this.language.code(),
    );
  }
}

/** `{{ session | iepHeldApart }}`: "2 days after the planned date". Empty when it was held as planned, or when one of the two days is not known. */
@Pipe({ name: 'iepHeldApart', pure: false })
export class IepHeldApartPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform({ plannedDate, heldDate }: Pick<IepSession, 'plannedDate' | 'heldDate'>): string {
    if (!plannedDate || !heldDate || plannedDate === heldDate) return '';
    const days = Math.round((Date.parse(heldDate) - Date.parse(plannedDate)) / 86_400_000);
    return this.transloco.translate(`iep.record.${days > 0 ? 'heldAfter' : 'heldBefore'}`, {
      days: unitText(Math.abs(days), 'day', this.language.code()),
    });
  }
}
