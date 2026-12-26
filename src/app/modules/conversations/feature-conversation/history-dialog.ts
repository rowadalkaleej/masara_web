import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogConfig,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { ErrorKey, FormField, ListSelect, Loaded } from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationStudent, REASON_MAX_LENGTH } from '../data-access/models';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, isFocusLeftBy } from '../ui/focus';
import { isolated } from '../ui/isolated';
import { textControl } from '../ui/text-control';

export interface HistoryDialogData {
  action: 'hide' | 'move';
  conversationId: string;
  /** Whom the conversation is about now. */
  student: ConversationStudent;
}

/** Closes when it is done, or with the error when what the page shows is out of date. */
export type HistoryDialogResult = 'done' | { error: ApiError };

const WARNING_ID = 'history-warning';

/** What `MatDialog.open` needs for the dialog. */
export function historyDialog(data: HistoryDialogData): MatDialogConfig<HistoryDialogData> {
  return {
    width: '32rem',
    maxWidth: 'calc(100vw - 32px)',
    // A screen reader says what cannot be undone when the dialog opens.
    ariaDescribedBy: WARNING_ID,
    data,
  };
}

/** The Head Supervisor hides a whole conversation, or moves it to another student. Both need a reason. */
@Component({
  selector: 'app-history-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ListSelect,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @let texts = 'conversations.history.' + data.action;
    <h2 mat-dialog-title>{{ texts + '.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="warning" [id]="warningId">
          {{ texts + '.warning' | transloco: { student: student() } }}
        </p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
        }
        @if (candidates) {
          <app-form-field
            class="student"
            [label]="'conversations.history.move.student' | transloco"
            for="move-student"
            [required]="true"
            [control]="form.controls.studentId"
          >
            <app-list-select
              inputId="move-student"
              formControlName="studentId"
              [list]="candidates"
              [textOf]="nameOf"
              emptyKey="conversations.history.move.none"
            />
          </app-form-field>
        }
        <app-form-field
          [label]="'conversations.history.reason' | transloco"
          for="history-reason"
          [required]="true"
          [hint]="'conversations.history.reasonHint' | transloco: { max }"
          [control]="form.controls.reason"
        >
          <mat-form-field>
            <textarea
              matInput
              id="history-reason"
              rows="3"
              dir="auto"
              formControlName="reason"
              required
            ></textarea>
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="outlined" type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button
          matButton="filled"
          class="save"
          [class.danger]="data.action === 'hide'"
          type="submit"
          [disabled]="busy()"
        >
          {{ texts + '.submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .warning {
      margin: 0 0 16px;
    }
    .student {
      display: block;
      margin-block-end: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class HistoryDialog {
  private readonly api = inject(ConversationsApi);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<HistoryDialog, HistoryDialogResult>>(MatDialogRef);
  protected readonly data = inject<HistoryDialogData>(MAT_DIALOG_DATA);
  private readonly moveFocus = focusMover();

  protected readonly warningId = WARNING_ID;
  protected readonly max = REASON_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  /** The students to choose from; null when nothing is moved. */
  protected readonly candidates =
    this.data.action === 'move'
      ? Loaded.now(() => this.api.moveCandidates(this.data.conversationId))
      : null;
  protected readonly form = new FormGroup({
    studentId: new FormControl(
      { value: '', disabled: !this.candidates },
      { nonNullable: true, validators: [Validators.required] },
    ),
    reason: textControl(REASON_MAX_LENGTH),
  });

  protected readonly nameOf = (student: ConversationStudent) =>
    personName(this.language.code(), student.fullNameAr, student.fullNameEn);
  protected readonly student = computed(() => isolated(this.nameOf(this.data.student)));

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { studentId, reason } = this.form.getRawValue();
    const { action, conversationId } = this.data;
    this.setBusy(true);
    this.error.set(null);
    const request =
      action === 'move'
        ? this.api.moveConversation(conversationId, studentId, reason.trim())
        : this.api.hideConversation(conversationId, reason.trim());
    request.subscribe({
      next: () => this.ref.close('done'),
      error: (e: ApiError) => {
        this.setBusy(false);
        if (isOutdated(e)) {
          this.ref.close({ error: e });
          return;
        }
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
        if (e.code === 'conversations.history.student_not_allowed') {
          this.form.controls.studentId.reset();
          this.candidates?.reload();
        }
        // It lost the focus while it was disabled.
        this.moveFocus((host) => {
          const save = host.querySelector<HTMLElement>('.save');
          return isFocusLeftBy(save) ? save : null;
        });
      },
    });
  }

  /** Stays open while it is being saved, so that the page behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}

/** Gone, hidden by somebody else meanwhile, or no longer theirs to act on: another try would not help. */
function isOutdated({ status, code }: ApiError): boolean {
  return status === 404 || status === 403 || code === 'conversations.history.already_hidden';
}
