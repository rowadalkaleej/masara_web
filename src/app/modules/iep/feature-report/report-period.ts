import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, TextLangDirective, Sentence } from '@shared';
import { GuardianReportAbout, ReportContent } from '../data-access/report-models';
import { IepIsolatedPipe } from '../ui/iep-ui';
import { IepTermPipe } from '../ui/report-title';

/** Which days a report is about, with their term, and when it was updated. On the letter and on paper. */
@Component({
  selector: 'app-report-period',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IepIsolatedPipe, IepTermPipe, TranslocoPipe, TextLangDirective, Sentence],
  template: `
    @if (about().term; as term) {
      <app-sentence [names]="term | iepTerm" /> ·
    }
    <bdi>{{ content().firstDay | appDate }}</bdi> – <bdi>{{ content().lastDay | appDate }}</bdi>
    @if (about().updatedOn; as on) {
      · {{ 'iep.report.updatedOn' | transloco: { on: (on | appDate | iepIsolated) } }}
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ReportPeriod {
  readonly content = input.required<Pick<ReportContent, 'firstDay' | 'lastDay'>>();
  readonly about = input.required<GuardianReportAbout>();
}
