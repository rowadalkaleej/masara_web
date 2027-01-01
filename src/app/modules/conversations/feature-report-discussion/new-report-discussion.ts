import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ErrorKey,
  FormField,
  HasUnsavedChanges,
  PageAbove,
  PageHeader,
  childAbove,
  WaitsDirective,
  Sentence,
} from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { TEXT_MAX_LENGTH } from '../data-access/models';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { textControl } from '../ui/text-control';

/**
 * The first message about a published progress report, from a guardian or a Supervisor. When somebody wrote about it meanwhile, the
 * message goes into the discussion that is there.
 */
@Component({
  selector: 'app-new-report-discussion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    MatButton,
    MatFormField,
    MatInput,
    PageHeader,
    ReactiveFormsModule,
    TranslocoPipe,
    WaitsDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'conversations.report.title.' + side() | transloco"
      [subtitle]="'conversations.report.subtitle.' + side() | transloco"
      [above]="above()"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e.params" />
      </div>
    }
    <form class="card" [formGroup]="form" (ngSubmit)="send()" novalidate>
      <app-form-field
        [label]="'conversations.report.message.' + side() | transloco"
        for="report-message"
        [required]="true"
        [control]="form.controls.message"
      >
        <mat-form-field>
          <textarea
            matInput
            id="report-message"
            rows="6"
            formControlName="message"
            dir="auto"
          ></textarea>
        </mat-form-field>
      </app-form-field>
      <div class="form-actions">
        <button matButton="outlined" type="button" [appWaits]="busy()" (click)="location.back()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'conversations.report.send' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class NewReportDiscussion implements HasUnsavedChanges {
  private readonly api = inject(ConversationsApi);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly location = inject(Location);

  /** `?reportId=` */
  readonly reportId = input<string>();
  /** `?studentId=`: whose report it is, from the page of a guardian. */
  readonly studentId = input<string>();

  /** Someone with both portals comes from the page of the one they are in. */
  protected readonly side = computed(() =>
    this.auth.portal() === 'guardian' ? 'guardian' : 'staff',
  );
  /** The report, and for a guardian their child. An address that does not have them leads to the conversations. */
  protected readonly above = computed<PageAbove[]>(() => {
    const [reportId, studentId] = [this.reportId(), this.studentId()];
    const labelKey = 'conversations.report.above';
    if (this.side() === 'guardian') {
      return reportId && studentId
        ? childAbove(studentId, null, [
            { labelKey, link: ['/my-children', studentId, 'reports', reportId] },
          ])
        : [{ labelKey: 'nav.myConversations', link: '/conversations' }];
    }
    return reportId
      ? [{ labelKey, link: ['/iep/reports', reportId] }]
      : [{ labelKey: 'nav.branchInbox', link: '/conversations/inbox' }];
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({ message: textControl(TEXT_MAX_LENGTH) });

  hasUnsavedChanges(): boolean {
    return !!this.form.controls.message.value.trim();
  }

  protected send(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const message = this.form.controls.message.value.trim();
    this.api.writeAboutReport(this.reportId() ?? '', message).subscribe({
      next: ({ id }) => {
        this.notifications.success(`conversations.report.sent.${this.side()}`);
        // The person may have gone to another page while it was being sent.
        if (this.destroyRef.destroyed) return;
        this.form.reset();
        // Back leads to the report, and not to an empty form.
        void this.router.navigate(['/conversations', id], { replaceUrl: true });
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
      },
    });
  }
}
