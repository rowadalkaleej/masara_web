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
import { Tag, TagTone, Translate, appDateText, listText, unitText } from '@shared';
import { DayRefusal, IepSession, SessionGap, SessionStatus } from '../data-access/session-models';
import { isolated } from './iep-ui';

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

/** What the text of a refusal has in it: the name of the day off, or the last day that is possible. Call it in an injection context. */
export function refusalParams(): (refusal: DayRefusal) => Record<string, string> {
  const dateText = appDateText();
  return ({ args }) => ({
    lastDay: isolated(dateText((args?.['lastDay'] as string) ?? null)),
    name: isolated((args?.['dayOffName'] as string) ?? ''),
  });
}

/** `{{ refusal.key | transloco: (refusal | iepRefusalParams) }}` */
@Pipe({ name: 'iepRefusalParams', pure: false })
export class IepRefusalParamsPipe implements PipeTransform {
  private readonly params = refusalParams();
  transform(refusal: DayRefusal): Record<string, string> {
    return this.params(refusal);
  }
}

const TONES: Record<SessionStatus, TagTone> = {
  Planned: 'primary',
  Draft: 'neutral',
  Incomplete: 'gold',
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
