import { inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { ReportContent, ReportKind } from '../data-access/report-models';
import { isolated, studentName } from '../ui/iep-ui';

/**
 * "Sara mastered two new skills", "Sara is working on 4 skills", or a plain sentence. A Final report looks back on the whole plan.
 * Call it in an injection context.
 */
export function reportHeadline(): (content: ReportContent, kind: ReportKind) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const t = (key: string, params: Record<string, unknown>): string =>
    transloco.translate(`iep.report.${key}`, params);
  /** Two is a word in both languages, though English has no form of its own for it. */
  const skillsText = (key: string, n: number) =>
    t(`${key}.${n === 2 ? 'two' : new Intl.PluralRules(language.code()).select(n)}`, { n });

  return ({ headline, student }, kind) => {
    const name = isolated(studentName(student, language.code()));
    const gender = student.gender ?? 'Unknown';
    const { masteredInPeriod = 0, workingOn = 0 } = headline ?? {};
    const isFinal = kind === 'Final';
    if (masteredInPeriod) {
      return isFinal
        ? t(`final.mastered.${gender}`, { name, skills: skillsText('skills', masteredInPeriod) })
        : t(`headline.mastered.${gender}`, {
            name,
            skills: skillsText('newSkills', masteredInPeriod),
          });
    }
    if (!workingOn) return t(isFinal ? 'final.plain' : 'headline.plain', { name });
    return t(isFinal ? `final.workedOnSkills.${gender}` : `headline.workingOn.${gender}`, {
      name,
      skills: skillsText('skills', workingOn),
    });
  };
}
