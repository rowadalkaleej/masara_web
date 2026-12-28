import { ChangeDetectionStrategy, Component, inject, input, viewChild } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LoadFailed, PageHeader, translationChanges } from '@shared';
import { openedReport } from '../data-access/opened-report';
import { studentName } from '../ui/iep-ui';
import { layOutOnPaper } from './paper';
import { PrintedReport } from './printed-report';

/** A progress report laid out for paper, for a guardian, in the language of the page. It is their own copy, so no print is logged. */
@Component({
  selector: 'app-report-print-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed, MatButton, MatIcon, PageHeader, PrintedReport, RouterLink, TranslocoPipe],
  template: `
    @let r = opened.report();
    <app-page-header [title]="'iep.report.print.title' | transloco">
      <div actions>
        <a
          matButton="outlined"
          [routerLink]="['/my-children', studentId(), 'reports', r?.id ?? reportId()]"
          >{{ 'iep.report.backToLetter' | transloco }}</a
        >
        @if (r) {
          <button matButton="filled" type="button" (click)="toPrinter()">
            <mat-icon svgIcon="print" /> {{ 'iep.print.print' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (r) {
      <app-printed-report [report]="r" />
    } @else if (opened.notFound()) {
      <div class="alert alert-danger" role="alert">{{ 'iep.report.notFound' | transloco }}</div>
    } @else if (opened.failed()) {
      <app-load-failed (retry)="opened.retry()" />
    } @else {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    app-printed-report {
      max-inline-size: 210mm;
      margin-inline: auto;
    }
    @media print {
      app-page-header {
        display: none;
      }
      app-printed-report {
        max-inline-size: none;
      }
    }
  `,
})
export class ReportPrintPage {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly studentId = input.required<string>();
  readonly reportId = input.required<string>();

  private readonly printed = viewChild(PrintedReport);
  protected readonly opened = openedReport(this.studentId, this.reportId, (id) => [
    '/my-children',
    this.studentId(),
    'reports',
    id,
    'print',
  ]);

  constructor() {
    layOutOnPaper(() => {
      this.translations();
      const report = this.opened.report();
      if (!report) return null;
      const lang = this.language.code();
      const kind = this.transloco.translate<string>(`iep.report.kinds.${report.kind}`);
      return {
        text: `${kind} · ${studentName(report.content.student, lang)}`,
        dir: lang === 'ar' ? 'rtl' : 'ltr',
      };
    });
  }

  protected toPrinter(): void {
    this.printed()?.fit();
    window.print();
  }
}
