import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, isFocusLeftBy } from '../ui/focus';

const INVALID: ValidationErrors = {
  api: { field: 'workingDays', code: 'conversations.responseTime.invalid' },
};

/** The number typed, in Western or Arabic digits; null when empty, NaN when it is not a whole number
 * or has more digits than always fit the 32-bit integer the API takes. */
function toWorkingDays(typed: string): number | null {
  const text = typed.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!text) return null;
  return /^\d{1,9}$/.test(text) ? Number(text) : NaN;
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
                inputmode="numeric"
                autocomplete="off"
              />
            </mat-form-field>
          </app-form-field>
        } @else if (state() === 'failed') {
          <button matButton="outlined" class="retry" type="button" (click)="load()">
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
        <button
          matButton="filled"
          class="save"
          type="submit"
          [disabled]="busy() || state() !== 'loaded'"
        >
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly moveFocus = focusMover();
  /** Of the response time that is shown; sent back with the save. */
  private version = 0;
  /** Someone else changed it since it was read here, which is said once their value is shown. */
  private changedMeanwhile = false;

  protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    workingDays: new FormControl('', { nonNullable: true, validators: [emptyOrFromOne] }),
  });

  constructor() {
    this.load();
  }

  protected load(hadFocusOnSave = false): void {
    this.state.set('loading');
    this.error.set(null);
    this.api
      .responseTime()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ workingDays, version }) => {
          this.version = version;
          this.form.setValue({ workingDays: workingDays === null ? '' : String(workingDays) });
          this.state.set('loaded');
          if (this.changedMeanwhile) {
            this.changedMeanwhile = false;
            this.error.set({ key: 'conversations.responseTime.changedMeanwhile', params: {} });
          }
          if (hadFocusOnSave) {
            this.returnToSave();
          } else {
            this.moveFocus((host) => host.querySelector('input'));
          }
        },
        error: (e: ApiError) => {
          this.state.set('failed');
          this.error.set(silentErrorKey(e));
          this.moveFocus((host) => host.querySelector<HTMLElement>('.retry'));
        },
      });
  }

  protected save(): void {
    const control = this.form.controls.workingDays;
    control.markAsTouched();
    if (this.form.invalid || this.busy() || this.state() !== 'loaded') return;
    const hadFocusOnSave = !!document.activeElement?.matches('.save');
    this.setBusy(true);
    this.error.set(null);
    this.api.setResponseTime(toWorkingDays(control.value), this.version).subscribe({
      next: () => {
        this.notifications.success('conversations.responseTime.saved');
        this.ref.close(true);
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.setBusy(false);
        if (e.status === 400) {
          applyFormErrors(this.form, e);
          // The one field is all there is to refuse, also when the API does not name it.
          if (control.valid) control.setErrors(INVALID);
          this.moveFocus((host) => host.querySelector('input'));
        } else if (e.code === 'common.concurrency_conflict') {
          // They see what the other person set before they decide to change it again.
          this.changedMeanwhile = true;
          this.load(hadFocusOnSave);
        } else {
          this.error.set(silentErrorKey(e));
          if (hadFocusOnSave) this.returnToSave();
        }
      },
    });
  }

  /** It lost the focus while it was disabled. Someone who has moved on meanwhile keeps their place. */
  private returnToSave(): void {
    this.moveFocus((host) => {
      const save = host.querySelector<HTMLElement>('.save');
      return isFocusLeftBy(save) ? save : null;
    });
  }

  /** Stays open while it is being saved, so that the inbox behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}
