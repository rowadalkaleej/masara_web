import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ReportKind, ReportSessions } from '../data-access/report-models';

/** What the letter and the printed report say in the same words. */

/** How it stands with a skill that is not worked on, as a translation key. A Final report has no "yet". */
export const notWorkedOnKey = (status: 'NotStarted' | 'Stopped', kind: ReportKind): string =>
  status === 'NotStarted' && kind === 'Final'
    ? 'iep.report.final.NotStarted'
    : `iep.report.others.${status}`;

/**
 * What became of the sessions: how many were held, not held with the reasons, being completed and not recorded yet. Empty without any
 * session. Call it in an injection context.
 */
export function sessionTexts(): (
  sessions: ReportSessions | undefined,
) => { text: string; reasons: string[] }[] {
  const transloco = inject(TranslocoService);
  const t = (key: string, params: object): string =>
    transloco.translate(`iep.report.sessions.${key}`, params);
  return (sessions) => {
    if (!sessions?.total) return [];
    const { held, total, notHeld, reasons, beingCompleted, notRecorded } = sessions;
    const lines = [{ text: t('held', { n: held, total }), reasons: [] as string[] }];
    if (notHeld) {
      lines.push({
        text: t('notHeld', { n: notHeld }),
        reasons: reasons.map(({ reason, count }) => t(`reasons.${reason}`, { n: count })),
      });
    }
    if (beingCompleted) {
      lines.push({ text: t('beingCompleted', { n: beingCompleted }), reasons: [] });
    }
    if (notRecorded) lines.push({ text: t('notRecorded', { n: notRecorded }), reasons: [] });
    return lines;
  };
}
