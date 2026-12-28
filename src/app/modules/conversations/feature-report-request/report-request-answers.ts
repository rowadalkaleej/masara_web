import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded } from '@shared';
import { ReportRequestsApi } from '../data-access/report-requests.api';
import { LinkReportData, LinkReportDialog, LinkReportResult } from './link-report-dialog';

/** The two ways in which a Supervisor answers a report request with a report: a new one of the student's IEP, or one that is published. */
@Component({
  selector: 'app-report-request-answers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed, MatButton, RouterLink, TranslocoPipe],
  template: `
    <section class="card" aria-labelledby="report-answers-title">
      <h2 id="report-answers-title" class="card-title">
        {{ 'conversations.reportRequest.answer.title' | transloco }}
      </h2>
      <p class="muted">{{ 'conversations.reportRequest.answer.hint' | transloco }}</p>
      <div class="actions">
        @if (iepId(); as id) {
          <a
            matButton="outlined"
            [routerLink]="['/iep/ieps', id]"
            [queryParams]="{ reportRequest: conversationId() }"
            >{{ 'conversations.reportRequest.answer.make' | transloco }}</a
          >
        }
        <button matButton="outlined" type="button" (click)="link()">
          {{ 'conversations.reportRequest.answer.link' | transloco }}
        </button>
      </div>
      @if (ieps.failed()) {
        <app-load-failed (retry)="ieps.reload()" />
      } @else if (ieps.value() && !iepId()) {
        <p class="muted">{{ 'conversations.reportRequest.answer.nothing' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 16px;
    }
    p {
      margin: 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block: 12px 0;
    }
    .actions + * {
      margin-block-start: 12px;
    }
  `,
})
export class ReportRequestAnswers {
  private readonly api = inject(ReportRequestsApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly conversationId = input.required<string>();
  readonly studentId = input.required<string>();
  /** The reports that are in the request. */
  readonly linkedIds = input.required<readonly string[]>();

  readonly linked = output<void>();
  /** The conversation is gone. */
  readonly outdated = output<void>();

  protected readonly ieps = Loaded.following(() => this.api.ieps(this.studentId()));
  /** Of which a report can be made: the Active one, or else the last that was completed. */
  protected readonly iepId = computed(() => {
    const ieps = this.ieps.value() ?? [];
    const iep =
      ieps.find((i) => i.status === 'Active') ?? ieps.find((i) => i.status === 'Completed');
    return iep?.id;
  });

  protected link(): void {
    this.dialog
      .open<LinkReportDialog, LinkReportData, LinkReportResult>(LinkReportDialog, {
        width: '32rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          conversationId: this.conversationId(),
          studentId: this.studentId(),
          linkedIds: this.linkedIds(),
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if (result === 'linked') {
          this.notifications.success('conversations.reportRequest.answer.dialog.done');
        }
        if (this.destroyRef.destroyed) return;
        if (result === 'linked') this.linked.emit();
        else this.outdated.emit();
      });
  }
}
