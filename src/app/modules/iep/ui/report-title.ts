import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { appDateText, localText, joinNames } from '@shared';
import { DISCARD_CODES, ReportAbout, ReportTerm } from '../data-access/report-models';
import { isolated } from './iep-ui';

/** The text of a code with which the system discarded a Draft, as a translation key. One that is not known here has a plain text. */
export const discardCodeKey = (code: string | null | undefined): string =>
  `iep.report.discardCodes.${DISCARD_CODES.find((known) => known === code) ?? 'other'}`;

/** `<app-sentence [names]="report.term | iepTerm" />`: "First term, 2025/2026". */
@Pipe({ name: 'iepTerm', pure: false })
export class IepTermPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform({ name, academicYear }: ReportTerm): string {
    const lang = this.language.code();
    return joinNames(
      [localText(lang, name), localText(lang, academicYear)],
      lang === 'ar' ? '، ' : ', ',
    );
  }
}

/** `{{ report | iepReportTitle }}`: what a report is called in a list, with its kind and its period. */
@Pipe({ name: 'iepReportTitle', pure: false })
export class IepReportTitlePipe implements PipeTransform {
  private readonly dateText = appDateText();
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  transform({
    kind,
    term,
    firstDay,
    lastDay,
  }: Pick<ReportAbout, 'kind' | 'term'> & { firstDay: string; lastDay: string }): string {
    return this.transloco.translate(`iep.reports.titles.${kind}`, {
      term: isolated(localText(this.language.code(), term?.name)),
      from: isolated(this.dateText(firstDay)),
      to: isolated(this.dateText(lastDay)),
    });
  }
}
