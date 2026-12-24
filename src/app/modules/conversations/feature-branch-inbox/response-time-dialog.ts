import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ErrorKey, FormField } from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { silentErrorKey } from '../ui/error-key';
import { focusMover } from '../ui/focus';

const INVALID: ValidationErrors = {
  api: { field: 'workingDays', code: 'conversations.responseTime.invalid' },
};

/** The number typed, in Western or Arabic digits; null when empty, NaN when it is not a whole number. */
function toWorkingDays(typed: string): number | null {
  const text = typed.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) : NaN;
}

function emptyOrFromOne(control: AbstractControl<string>): ValidationErrors | null {
  const workingDays = toWorkingDays(control.value);
  return workingDays === null || workingDays >= 1 ? null : INVALID;
}

/** How many working days the Supervisors of the whole school have to answer. Closes with `true` once it is saved. */
@Component({
  selector: 'app-response-time-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'conversations.responseTime.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="about muted">{{ 'conversations.responseTime.wholeSchool' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
        }
        @if (state() === 'loaded') {
          <app-form-field
            [label]="'conversations.responseTime.workingDays' | transloco"
            for="working-days"
            [hint]="'conversations.responseTime.hint' | transloco"
            [control]="form.controls.workingDays"
          >
            <mat-form-field>
              <!-- Not a number field: that one gives nothing for what is not a number, which would be saved as empty. -->
              <input
                matInput
                id="working-days"
                formControlName="workingDays"
                dir="ltr"
                inputmode="numeric"
                autocomplete="off"
              />
            </mat-form-field>
          </app-form-field>
        } @else if (state() === 'failed') {
          <button matButton="outlined" type="button" (click)="load()">
            {{ 'conversations.retry' | transloco }}
          </button>
        } @else {
          <p class="muted">{{ 'common.loading' | transloco }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="outlined" type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="busy() || state() !== 'loaded'">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .about {
      margin: 0 0 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    input {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ResponseTimeDialog {
  private readonly api = inject(ConversationsApi);
  private readonly notifications = inject(NotificationService);
  private readonly ref = inject<MatDialogRef<ResponseTimeDialog, boolean>>(MatDialogRef);
  private readonly moveFocus = focusMover();

  protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    workingDays: new FormControl('', { nonNullable: true, validators: [emptyOrFromOne] }),
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.error.set(null);
    this.api.responseTime().subscribe({
      next: ({ workingDays }) => {
        this.form.setValue({ workingDays: workingDays === null ? '' : String(workingDays) });
        this.state.set('loaded');
        this.moveFocus((host) => host.querySelector('input'));
      },
      error: (e: ApiError) => {
        this.state.set('failed');
        this.error.set(silentErrorKey(e));
      },
    });
  }

  protected save(): void {
    const control = this.form.controls.workingDays;
    control.markAsTouched();
    if (this.form.invalid || this.busy() || this.state() !== 'loaded') return;
    this.setBusy(true);
    this.error.set(null);
    this.api.setResponseTime(toWorkingDays(control.value)).subscribe({
      next: () => {
        this.notifications.success('conversations.responseTime.saved');
        this.ref.close(true);
      },
      error: (e: ApiError) => {
        this.setBusy(false);
        if (e.status === 400) {
          // The one field is all there is to refuse, whether the API names it or not.
          control.setErrors(INVALID);
        } else if (e.code === 'common.concurrency_conflict') {
          this.error.set({ key: 'conversations.responseTime.changedMeanwhile', params: {} });
        } else {
          this.error.set(silentErrorKey(e));
        }
      },
    });
  }

  /** Stays open while it is being saved, so that the inbox behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}
