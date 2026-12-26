import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { ApiError, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FormField, applyDefinitionErrors } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { EducationalDiagnosis, ReDiagnosis, StudentRef } from '../data-access/models';
import {
  DialogResult,
  DxNamePipe,
  diagnosisErrorKey,
  mustReload,
  notBefore,
  todayIn,
} from '../ui/diagnosis-ui';
import { StartReDiagnosisData, StartReDiagnosisDialog } from './start-re-diagnosis-dialog';

/**
 * The next re-diagnosis of a student who has an approved diagnosis: a Supervisor starts it, and sets the day to be
 * reminded of it. A reader sees the card only for that day.
 */
@Component({
  selector: 'app-re-diagnosis-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    DxNamePipe,
    FormField,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @let r = reDiagnosis();
    @if (shown()) {
      <section class="card">
        <div class="title">
          <h2 class="card-title">{{ 'diagnosis.reDiagnosis.title' | transloco }}</h2>
          @if (r.canStart) {
            <button matButton="outlined" type="button" [disabled]="busy()" (click)="start()">
              {{ 'diagnosis.reDiagnosis.start.action' | transloco }}
            </button>
          }
        </div>
        @if (canEdit() && !r.canStart) {
          <p class="muted">
            {{ 'diagnosis.reDiagnosis.' + (hasLeft() ? 'studentLeft' : 'openFirst') | transloco }}
          </p>
        }
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (editing(); as opened) {
          <form [formGroup]="form" (ngSubmit)="saveDate(opened)" novalidate>
            <app-form-field
              [label]="'diagnosis.reDiagnosis.dueOn' | transloco"
              for="re-diagnosis-due"
              [required]="true"
              [hint]="'diagnosis.reDiagnosis.dueHint' | transloco"
              [control]="form.controls.dueOn"
            >
              <mat-form-field>
                <input
                  matInput
                  type="date"
                  id="re-diagnosis-due"
                  [attr.min]="today()"
                  formControlName="dueOn"
                />
              </mat-form-field>
            </app-form-field>
            <div class="form-actions">
              <button matButton type="button" [disabled]="busy()" (click)="stop()">
                {{ 'common.cancel' | transloco }}
              </button>
              <button matButton="filled" type="submit" [disabled]="busy()">
                {{ 'common.save' | transloco }}
              </button>
            </div>
          </form>
        } @else {
          @if (r.dueOn) {
            <p>
              <strong>
                {{ 'diagnosis.reDiagnosis.dueOn' | transloco }}:
                <bdi>{{ r.dueOn | appDate }}</bdi>
              </strong>
            </p>
            <p class="muted">
              {{ 'diagnosis.reDiagnosis.setBy' | transloco }} {{ r.setBy | dxName }} ·
              <bdi>{{ r.setAt | appDate: 'datetime' }}</bdi>
            </p>
          } @else {
            <p>{{ 'diagnosis.reDiagnosis.noDueDate' | transloco }}</p>
          }
          @if (canEdit()) {
            <div class="buttons">
              @if (!hasLeft()) {
                <button matButton type="button" [disabled]="busy()" (click)="edit()">
                  {{
                    (r.dueOn ? 'diagnosis.reDiagnosis.changeDate' : 'diagnosis.reDiagnosis.setDate')
                      | transloco
                  }}
                </button>
              }
              @if (r.dueOn) {
                <button matButton type="button" [disabled]="busy()" (click)="save(null, r)">
                  {{ 'diagnosis.reDiagnosis.clearDate' | transloco }}
                </button>
              }
            </div>
          }
        }
      </section>
    }
  `,
  styles: `
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-end: 12px;
    }
    .title .card-title {
      margin: 0;
    }
    p {
      margin: 0 0 8px;
    }
    form {
      max-inline-size: 20rem;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
    }
  `,
})
export class ReDiagnosisCard {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly settings = inject(EffectiveSettingsService);

  readonly student = input.required<StudentRef>();
  readonly reDiagnosis = input.required<ReDiagnosis>();
  /** Set, change and clear the date. */
  readonly canEdit = input.required<boolean>();
  readonly saved = output<ReDiagnosis>();
  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  /** The API then starts no re-diagnosis and sets no date for them. */
  protected readonly hasLeft = computed(
    () => !['Applicant', 'Active'].includes(this.student().status),
  );
  protected readonly shown = computed(() => this.canEdit() || !!this.reDiagnosis().dueOn);
  protected readonly today = computed(() => todayIn(this.settings.timeZone()));
  /** What the form was opened with. Its version is sent, so that a change made since is not overwritten. */
  protected readonly editing = signal<ReDiagnosis | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    dueOn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBefore(() => this.today())],
    }),
  });

  /** Goes on to the new diagnosis. */
  protected start(): void {
    const { id: studentId } = this.student();
    this.dialog
      .open<
        StartReDiagnosisDialog<EducationalDiagnosis>,
        StartReDiagnosisData<EducationalDiagnosis>,
        DialogResult<EducationalDiagnosis>
      >(StartReDiagnosisDialog, {
        width: '40rem',
        maxWidth: 'calc(100vw - 32px)',
        data: {
          studentId,
          hasDueDate: !!this.reDiagnosis().dueOn,
          titleKey: 'diagnosis.reDiagnosis.start.title',
          actionKey: 'diagnosis.reDiagnosis.start.confirm',
          send: (useNewVersionOf) => this.api.startReDiagnosis(studentId, useNewVersionOf),
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
          return;
        }
        this.notifications.success('diagnosis.reDiagnosis.start.done');
        void this.router.navigate(['/diagnosis/educational-diagnoses', result.done.id]);
      });
  }

  protected edit(): void {
    const current = this.reDiagnosis();
    this.form.reset({ dueOn: current.dueOn ?? '' });
    this.error.set(null);
    this.editing.set(current);
  }

  protected stop(): void {
    this.error.set(null);
    this.editing.set(null);
  }

  protected saveDate(opened: ReDiagnosis): void {
    this.form.markAllAsTouched();
    if (this.form.valid) this.save(this.form.getRawValue().dueOn, opened);
  }

  /** Null clears the date. */
  protected save(dueOn: string | null, { version }: ReDiagnosis): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.setReDiagnosisDueDate(this.student().id, dueOn, version).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.editing.set(null);
        this.notifications.success('diagnosis.saved');
        this.saved.emit(saved);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else if (e.code !== 'diagnosis.educational_diagnoses.due_date_in_past' && mustReload(e)) {
          this.editing.set(null);
          this.outdated.emit(e);
        } else {
          this.error.set(diagnosisErrorKey(e));
        }
      },
    });
  }
}
