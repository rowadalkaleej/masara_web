import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Translate, appDateText } from '@shared';
import { DayRefusal, IepSession } from '../data-access/session-models';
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
