import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Translate } from '@shared';
import { IepSession } from '../data-access/session-models';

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
