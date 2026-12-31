import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, Loaded, applyDefinitionErrors, WaitsDirective } from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ErasureRequestItem } from '../data-access/erasure.models';
import { ErasureStudent } from '../ui/erasure-student';
import {
  TEXT_MAX,
  dayText,
  isUnanswered,
  isolate,
  oneOf,
  refusalKey,
  studentOf,
  textOrNull,
} from '../ui/erasure-ui';
import { StudentNamePipe } from '../ui/student-ui';
import { TellChoice, tellControl } from '../ui/tell-choice';
import { ErasureStore } from './erasure.store';

export interface ApproveDialogData {
  request: ErasureRequestItem;
  /** It asks for the erasure and keeps the answer: this dialog can be gone by then. */
  store: ErasureStore;
}

/** `unknown` when no answer came: whether the data is gone shows only in the list. */
export type ApproveResult = 'erased' | 'unknown';

/**
 * Approves a request, which erases the student. First it says what goes, what stays, until which day and why. The name of
 * the student is typed in, because it cannot be undone.
 */
@Component({
  selector: 'app-approve-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LoadFailed,
    TellChoice,
    ErasureStudent,
    StudentNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.erasure.approve.title' | transloco }}</h2>
    <app-erasure-student [student]="student" />
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (preview.failed()) {
          <app-load-failed (retry)="preview.reload()" />
        } @else if (preview.loading()) {
          <p role="status">{{ 'common.loading' | transloco }}</p>
        }
        @if (preview.value(); as p) {
          @if (p.isActive || p.isOnHold) {
            <p class="alert alert-warning">
              {{
                (p.isActive ? 'students.erasure.approve.active' : 'students.erasure.approve.onHold')
                  | transloco
              }}
            </p>
          } @else {
            <section class="goes">
              <h3>{{ 'students.erasure.approve.goes' | transloco }}</h3>
              @for (part of p.goes; track part) {
                <p>
                  <strong>{{ 'students.erasure.parts.' + part | transloco }}</strong><br />{{
                    'students.erasure.partTexts.' + part | transloco
                  }}
                </p>
              }
            </section>
            @if (p.stays.length) {
              <section class="stays">
                <h3>{{ 'students.erasure.approve.stays' | transloco }}</h3>
                @for (part of p.stays; track part) {
                  <p>
                    <strong>{{ 'students.erasure.parts.' + part | transloco }}</strong><br />{{
                      'students.erasure.partTexts.' + part | transloco
                    }}
                  </p>
                }
                <p>
                  {{
                    p.medicalKeptUntil
                      ? ('students.erasure.approve.until'
                        | transloco: { day: day(p.medicalKeptUntil) })
                      : ('students.erasure.approve.untilUnknown' | transloco)
                  }}
                </p>
              </section>
            }
            <p>{{ 'students.erasure.backups' | transloco: { day: day(p.backupExpiresOn) } }}</p>
            <div class="fields">
              <app-tell-choice [control]="form.controls.tell" [contact]="request.contact" />
              <app-form-field
                [label]="'students.erasure.note' | transloco"
                for="approve-note"
                [hint]="'students.erasure.noteHint' | transloco"
                [control]="form.controls.note"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    id="approve-note"
                    rows="2"
                    dir="auto"
                    formControlName="note"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
              <p class="alert alert-danger">
                {{ 'students.erasure.approve.final' | transloco }}
              </p>
              <app-form-field
                [label]="
                  'students.erasure.typeName' | transloco: { name: isolate(student | studentName) }
                "
                for="approve-name"
                [required]="true"
                [hint]="
                  student.fullNameEn ? ('students.erasure.typeNameHint' | transloco) : undefined
                "
                [control]="form.controls.name"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="approve-name"
                    dir="auto"
                    autocomplete="off"
                    formControlName="name"
                  />
                </mat-form-field>
              </app-form-field>
            </div>
          }
        }
      </mat-dialog-content>
      <!-- Beside the button: the content is long, and its top is out of sight there. -->
      @if (error(); as e) {
        <div class="alert alert-danger refused" role="alert">{{ e | transloco }}</div>
      }
      <mat-dialog-actions align="end">
        @if (unknown()) {
          <button matButton="filled" type="button" [mat-dialog-close]="'unknown'">
            {{ 'common.close' | transloco }}
          </button>
        } @else {
          <button matButton type="button" mat-dialog-close [appWaits]="busy()">
            {{ 'common.cancel' | transloco }}
          </button>
          @if (canErase()) {
            <button matButton="filled" class="danger" type="submit" [appWaits]="busy()">
              {{ 'students.erasure.approve.submit' | transloco }}
            </button>
          }
        }
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    p {
      margin: 0 0 8px;
    }
    .fields {
      display: grid;
      gap: 16px;
      margin-block-start: 16px;
    }
    .fields .alert {
      margin: 0;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .refused {
      margin: 8px 24px 0;
    }
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ApproveDialog {
  private readonly api = inject(ErasureApi);
  private readonly ref = inject<MatDialogRef<ApproveDialog, ApproveResult>>(MatDialogRef);
  private readonly data = inject<ApproveDialogData>(MAT_DIALOG_DATA);
  protected readonly request = this.data.request;
  protected readonly student = studentOf(this.request);
  protected readonly isolate = isolate;
  protected readonly day = dayText();
  protected readonly preview = Loaded.now(() => this.api.preview(this.request.id));

  protected readonly busy = signal(false);
  protected readonly unknown = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    tell: tellControl(),
    note: new FormControl('', { nonNullable: true, validators: Validators.maxLength(TEXT_MAX) }),
    name: new FormControl('', {
      nonNullable: true,
      validators: oneOf(this.request.studentNameAr, this.request.studentNameEn),
    }),
  });

  protected canErase(): boolean {
    const p = this.preview.value();
    return !!p && !p.isActive && !p.isOnHold;
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (!this.canErase() || this.form.invalid || this.busy() || this.unknown()) return;
    const { tell, note } = this.form.getRawValue();
    const parts = this.preview.value()!.goes;
    this.busy.set(true);
    this.error.set(null);
    this.data.store.approve(this.request, { parts, tell: tell!, note: textOrNull(note) }).then(
      () => this.ref.close('erased'),
      (e: ApiError) => {
        this.busy.set(false);
        this.unknown.set(isUnanswered(e));
        if (e.code === 'students.erasure.parts_changed') {
          // What was confirmed is not what goes now, so it is shown and confirmed again.
          this.form.controls.name.reset();
          this.preview.reload();
        }
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? null)
            : isUnanswered(e)
              ? 'students.erasure.approve.noAnswer'
              : refusalKey(e),
        );
      },
    );
  }
}
