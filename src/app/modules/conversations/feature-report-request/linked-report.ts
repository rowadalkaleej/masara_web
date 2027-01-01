import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  ErrorKey,
  appDateText,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { ConversationReader, LinkedReport } from '../data-access/models';
import { ReportRequestsApi } from '../data-access/report-requests.api';
import { silentErrorKey } from '../ui/error-key';
import { isolated } from '../ui/isolated';

/** A progress report in the line that answers a report request: the way to it for its reader, and for a Supervisor to take it out. */
@Component({
  selector: 'app-linked-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, RouterLink, TranslocoPipe, WaitsDirective, TextLangDirective, Sentence],
  template: `
    @let name = 'conversations.report.discussion' | transloco: days();
    <div class="report">
      @if (link(); as to) {
        <a [routerLink]="to"
          ><bdi>{{ name }}</bdi></a
        >
      } @else {
        <span
          ><bdi>{{ name }}</bdi></span
        >
      }
      @if (canRemove()) {
        <button
          matButton
          class="remove-report"
          type="button"
          [appWaits]="busy()"
          [attr.aria-label]="'conversations.reportRequest.remove.name' | transloco: days()"
          (click)="remove()"
        >
          {{ 'conversations.reportRequest.remove.action' | transloco }}
        </button>
      }
    </div>
    @if (report().isWithdrawn && reader(); as r) {
      <p class="muted">{{ 'conversations.reportRequest.withdrawn.' + r | transloco }}</p>
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
  `,
  styles: `
    .report {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      font-size: 14px;
    }
    /* High enough for a thumb. */
    .report > :is(a, span) {
      padding-block: 10px;
      line-height: 21px;
    }
    /* Its text lines up with the report when it is below it. */
    .remove-report {
      margin-inline-start: -12px;
    }
    p {
      margin: 0;
    }
    .alert {
      margin-block-start: 8px;
    }
  `,
})
export class LinkedReportView {
  private readonly api = inject(ReportRequestsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dateText = appDateText();
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);

  readonly conversationId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly report = input.required<LinkedReport>();
  /** Null while not known. */
  readonly reader = input.required<ConversationReader | null>();
  readonly canRemove = input(false);

  readonly removed = output<void>();
  /** Somebody else took it out before, or the conversation is gone. */
  readonly outdated = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly days = computed(() => ({
    firstDay: isolated(this.dateText(this.report().firstDay)),
    lastDay: isolated(this.dateText(this.report().lastDay)),
  }));
  /** Each side has a page of its own for a report. A withdrawn one is only there for the staff. */
  protected readonly link = computed(() => {
    const { reportId, isWithdrawn } = this.report();
    if (this.reader() === 'staff') return ['/iep/reports', reportId];
    return this.reader() === 'guardian' && !isWithdrawn
      ? ['/my-children', this.studentId(), 'reports', reportId]
      : null;
  });

  protected async remove(): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.reportRequest.remove.title',
      messageKey: 'conversations.reportRequest.remove.message',
      params: this.days(),
      acceptKey: 'conversations.reportRequest.remove.action',
      danger: true,
    });
    if (!confirmed || this.busy() || this.destroyRef.destroyed) return;
    this.busy.set(true);
    this.error.set(null);
    // Not cut off when the page is left: that would abort the request.
    this.api.remove(this.conversationId(), this.report().reportId).subscribe({
      next: () => {
        this.notifications.success('conversations.reportRequest.remove.done');
        if (this.destroyRef.destroyed) return;
        this.removed.emit();
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        if (e.status === 404) {
          this.outdated.emit();
          return;
        }
        this.error.set(silentErrorKey(e));
      },
    });
  }
}
