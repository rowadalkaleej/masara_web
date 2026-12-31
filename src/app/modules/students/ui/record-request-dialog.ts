import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { EffectiveSettingsService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, ListSelect, Loaded, todayIn, WaitsDirective } from '@shared';
import { ErasureApi } from '../data-access/erasure.api';
import { ERASURE_ASKERS, ErasureAsker } from '../data-access/erasure.models';
import { GuardianItem, StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ErasureStudent } from './erasure-student';
import { TEXT_MAX, isAdult, notBlank, textOrNull } from './erasure-ui';
import { formSender } from './form-sender';

/**
 * Records that somebody asked at the school for the erasure of a student: who, a contact for the answer, and from 18 the
 * proof that the guardianship continues. Closes with true once it is recorded.
 */
@Component({
  selector: 'app-record-request-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ListSelect,
    ErasureStudent,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'students.erasure.request.record' | transloco }}</h2>
    <app-erasure-student [student]="student" />
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <p class="muted">{{ 'students.erasure.request.due' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="fields">
          <app-form-field
            [label]="'students.erasure.request.askedBy' | transloco"
            for="erasure-asked-by"
            [required]="true"
            [hint]="
              askedBy() === 'Student' ? ('students.erasure.request.studentHint' | transloco) : ''
            "
            [control]="form.controls.askedBy"
          >
            <mat-radio-group
              id="erasure-asked-by"
              aria-labelledby="erasure-asked-by-label"
              formControlName="askedBy"
            >
              @for (a of askers; track a) {
                <mat-radio-button [value]="a">{{
                  'students.erasure.askers.' + a | transloco
                }}</mat-radio-button>
              }
            </mat-radio-group>
          </app-form-field>
          @if (askedBy() === 'Guardian') {
            <app-form-field
              [label]="'students.erasure.request.guardian' | transloco"
              for="erasure-guardian"
              [required]="true"
              [control]="form.controls.guardianUserId"
            >
              <app-list-select
                inputId="erasure-guardian"
                formControlName="guardianUserId"
                [list]="guardians"
                [idOf]="guardianId"
                [textOf]="guardianName"
                emptyKey="students.erasure.request.noGuardians"
              />
            </app-form-field>
          } @else if (askedBy() === 'FormerGuardian') {
            <div class="form-grid">
              <app-form-field
                [label]="'students.erasure.request.name' | transloco"
                for="erasure-name"
                [required]="true"
                [control]="form.controls.name"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="erasure-name"
                    dir="auto"
                    autocomplete="off"
                    formControlName="name"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.erasure.request.relation' | transloco"
                for="erasure-relation"
                [required]="true"
                [control]="form.controls.relation"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="erasure-relation"
                    dir="auto"
                    autocomplete="off"
                    formControlName="relation"
                  />
                </mat-form-field>
              </app-form-field>
            </div>
          }
          @if (needsProof()) {
            <app-form-field
              [label]="'students.erasure.request.proof' | transloco"
              for="erasure-proof"
              [required]="true"
              [hint]="'students.erasure.request.proofHint' | transloco"
              [control]="form.controls.guardianshipProof"
            >
              <mat-form-field>
                <textarea
                  matInput
                  id="erasure-proof"
                  rows="2"
                  dir="auto"
                  formControlName="guardianshipProof"
                ></textarea>
              </mat-form-field>
            </app-form-field>
          }
          <app-form-field
            [label]="'students.erasure.request.contact' | transloco"
            for="erasure-contact"
            [hint]="'students.erasure.request.contactHint' | transloco"
            [control]="form.controls.contact"
          >
            <mat-form-field>
              <input
                matInput
                id="erasure-contact"
                dir="ltr"
                autocomplete="off"
                formControlName="contact"
              />
            </mat-form-field>
          </app-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="busy()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields {
      display: grid;
      gap: 16px;
    }
    .form-grid {
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    }
    mat-form-field {
      inline-size: 100%;
    }
    mat-radio-group {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class RecordRequestDialog {
  private readonly api = inject(ErasureApi);
  private readonly students = inject(StudentsApi);
  private readonly ref = inject<MatDialogRef<RecordRequestDialog, boolean>>(MatDialogRef);
  protected readonly student = inject<StudentDetails>(MAT_DIALOG_DATA);
  /** By the date of birth, or because the API asked for the proof. */
  private readonly adult = signal(
    isAdult(this.student.dateOfBirth, todayIn(inject(EffectiveSettingsService).timeZone())),
  );
  protected readonly askers = ERASURE_ASKERS;
  protected readonly guardians = Loaded.now(() => this.students.guardians(this.student.id));
  protected readonly guardianId = (g: GuardianItem) => g.userId;
  protected readonly guardianName = (g: GuardianItem) => g.parent.fullName;

  protected readonly form = new FormGroup({
    askedBy: new FormControl<ErasureAsker | null>(null, Validators.required),
    guardianUserId: new FormControl<string | null>(null, Validators.required),
    name: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(200)],
    }),
    relation: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(100)],
    }),
    guardianshipProof: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(TEXT_MAX)],
    }),
    contact: new FormControl('', { nonNullable: true, validators: Validators.maxLength(256) }),
  });
  private readonly sender = formSender(this.form);
  protected readonly busy = this.sender.busy;
  protected readonly error = this.sender.error;
  protected readonly askedBy = toSignal(this.form.controls.askedBy.valueChanges, {
    initialValue: null,
  });
  protected readonly needsProof = computed(
    () => this.adult() && !!this.askedBy() && this.askedBy() !== 'Student',
  );

  constructor() {
    this.ask(null);
    this.form.controls.askedBy.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((asker) => this.ask(asker));
  }

  /** Only what belongs to the choice is asked for; what was typed for another one stays. */
  private ask(asker: ErasureAsker | null): void {
    const { guardianUserId, name, relation, guardianshipProof } = this.form.controls;
    const isAsked = [
      [guardianUserId, asker === 'Guardian'],
      [name, asker === 'FormerGuardian'],
      [relation, asker === 'FormerGuardian'],
      [guardianshipProof, this.adult() && !!asker && asker !== 'Student'],
    ] as const;
    for (const [control, asked] of isAsked) {
      if (asked) control.enable();
      else control.disable();
    }
  }

  protected submit(): void {
    // Without what is disabled, which belongs to another choice.
    const v = this.form.value;
    this.sender.send(
      () =>
        this.api.record(this.student, {
          askedBy: v.askedBy!,
          guardianUserId: v.guardianUserId ?? null,
          name: textOrNull(v.name ?? ''),
          relation: textOrNull(v.relation ?? ''),
          contact: textOrNull(v.contact ?? ''),
          guardianshipProof: textOrNull(v.guardianshipProof ?? ''),
        }),
      () => this.ref.close(true),
      (e) => {
        if (e.code !== 'students.erasure_requests.proof_required') return;
        this.adult.set(true);
        this.ask(this.form.controls.askedBy.value);
      },
    );
  }
}
