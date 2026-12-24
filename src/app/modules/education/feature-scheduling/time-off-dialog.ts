import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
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
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors, localName } from '@shared';
import { debounceTime, distinctUntilChanged, filter, map } from 'rxjs';
import { Loaded } from '../data-access/loaded';
import { AbsencePerson, TimeOffInput } from '../data-access/models';
import { SchedulingApi } from '../data-access/scheduling.api';
import { messageError, notBlank, schedulingErrorKey } from '../ui/scheduling-forms';
import { TimeOffKind } from './time-off-card';

/** How long typing must pause before the server is asked. */
export const SEARCH_DEBOUNCE_MS = 250;

const END_BEFORE_START = 'education.scheduling.errors.end_before_start';

export interface TimeOffDialogData {
  branchId: string;
  /** What the user may add; with one only, there is no question of who. */
  kinds: readonly TimeOffKind[];
}

/** A person of the list, not only a text typed. */
function chosen({ value }: AbstractControl<unknown>): ValidationErrors | null {
  if (typeof value === 'object' && value) return null;
  return typeof value === 'string' && value.trim()
    ? messageError('education.scheduling.timeOff.choosePerson')
    : { required: true };
}

/** `yyyy-MM-dd` texts compare as the dates do. */
function notBeforeStart(control: AbstractControl<string>): ValidationErrors | null {
  const start: string = control.parent?.get('startDate')?.value ?? '';
  return control.value && start && control.value < start ? messageError(END_BEFORE_START) : null;
}

/**
 * Adds a Day off or an absence: first who (the whole branch, or one person), then the day or days. Closes with what was
 * added.
 */
@Component({
  selector: 'app-time-off-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatRadioGroup,
    MatRadioButton,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'education.scheduling.addTimeOff' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="fields">
          @if (data.kinds.length > 1) {
            <app-form-field
              [label]="'education.scheduling.timeOff.who' | transloco"
              for="time-off-who"
              [required]="true"
              [control]="form.controls.who"
            >
              <mat-radio-group
                id="time-off-who"
                aria-labelledby="time-off-who-label"
                formControlName="who"
              >
                <mat-radio-button value="daysOff">{{
                  'education.scheduling.timeOff.wholeBranch' | transloco
                }}</mat-radio-button>
                <mat-radio-button value="absences">{{
                  'education.scheduling.timeOff.onePerson' | transloco
                }}</mat-radio-button>
              </mat-radio-group>
            </app-form-field>
          }
          @if (who() === 'daysOff') {
            <app-form-field
              [label]="'education.scheduling.timeOff.name' | transloco"
              for="time-off-name"
              [required]="true"
              [control]="form.controls.name"
            >
              <mat-form-field>
                <input
                  matInput
                  id="time-off-name"
                  formControlName="name"
                  dir="auto"
                  autocomplete="off"
                />
              </mat-form-field>
            </app-form-field>
          } @else if (who() === 'absences') {
            <div>
              <app-form-field
                [label]="'education.scheduling.timeOff.person' | transloco"
                for="time-off-person"
                [required]="true"
                [control]="form.controls.person"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="time-off-person"
                    formControlName="person"
                    [matAutocomplete]="auto"
                    autocomplete="off"
                    [placeholder]="'education.scheduling.timeOff.search' | transloco"
                  />
                  <mat-autocomplete #auto="matAutocomplete" [displayWith]="personName">
                    @for (person of people.value()?.items; track person.id) {
                      <mat-option [value]="person"
                        ><bdi>{{ personName(person) }}</bdi></mat-option
                      >
                    }
                    @if (people.value(); as found) {
                      @if (!found.items.length) {
                        <mat-option disabled>{{
                          'education.scheduling.timeOff.noMatch' | transloco
                        }}</mat-option>
                      } @else if (found.totalCount > found.items.length) {
                        <mat-option disabled>{{
                          'education.scheduling.timeOff.more' | transloco
                        }}</mat-option>
                      }
                    }
                  </mat-autocomplete>
                </mat-form-field>
              </app-form-field>
              @if (people.failed()) {
                <div class="search-failed" role="alert">
                  {{ 'education.scheduling.timeOff.searchFailed' | transloco }}
                  <button type="button" class="link-button" (click)="people.reload()">
                    {{ 'education.scheduling.retry' | transloco }}
                  </button>
                </div>
              }
            </div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'education.scheduling.timeOff.from' | transloco"
              for="time-off-start"
              [required]="true"
              [control]="form.controls.startDate"
            >
              <mat-form-field>
                <input
                  matInput
                  id="time-off-start"
                  type="date"
                  max="9999-12-31"
                  formControlName="startDate"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="'education.scheduling.timeOff.to' | transloco"
              for="time-off-end"
              [hint]="'education.scheduling.timeOff.toHint' | transloco"
              [control]="form.controls.endDate"
            >
              <mat-form-field>
                <input
                  #end
                  matInput
                  id="time-off-end"
                  type="date"
                  [min]="form.controls.startDate.value"
                  max="9999-12-31"
                  formControlName="endDate"
                />
              </mat-form-field>
            </app-form-field>
          </div>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="saving()">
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
    .search-failed {
      margin-block-start: 8px;
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
  `,
})
export class TimeOffDialog {
  private readonly api = inject(SchedulingApi);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<TimeOffDialog, TimeOffKind>>(MatDialogRef);
  protected readonly data = inject<TimeOffDialogData>(MAT_DIALOG_DATA);
  private readonly endInput = viewChild.required<ElementRef<HTMLInputElement>>('end');

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    who: new FormControl<TimeOffKind | null>(null, Validators.required),
    name: new FormControl('', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(200)],
    }),
    person: new FormControl<AbsencePerson | string>('', {
      nonNullable: true,
      validators: chosen,
    }),
    startDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    endDate: new FormControl('', { nonNullable: true, validators: notBeforeStart }),
  });
  protected readonly who = toSignal(this.form.controls.who.valueChanges, { initialValue: null });

  private term = '';
  protected readonly people = new Loaded(() =>
    this.api.absencePeople(this.data.branchId, this.term),
  );

  constructor() {
    const { who, name, person, startDate, endDate } = this.form.controls;
    name.disable();
    person.disable();
    // Only what belongs to the choice is asked for; what was typed for the other one stays.
    who.valueChanges.pipe(takeUntilDestroyed()).subscribe((kind) => {
      if (kind === 'daysOff') name.enable();
      else name.disable();
      if (kind === 'absences') {
        person.enable();
        if (!this.people.value()) this.people.reload();
      } else person.disable();
    });
    startDate.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => endDate.updateValueAndValidity());
    person.valueChanges
      .pipe(
        filter((value) => typeof value === 'string'),
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        filter((term) => term !== this.term),
        takeUntilDestroyed(),
      )
      .subscribe((term) => {
        this.term = term;
        this.people.reload();
      });
    if (this.data.kinds.length === 1) who.setValue(this.data.kinds[0]);
  }

  protected readonly personName = (person: AbsencePerson | string | null): string =>
    !person || typeof person === 'string'
      ? (person ?? '')
      : localName(this.language.code(), person.fullName, person.fullNameEn || person.fullName);

  protected submit(): void {
    const { endDate, person } = this.form.controls;
    endDate.updateValueAndValidity();
    // A date typed in part reads as empty, which would add one day instead of the range that was meant.
    if (this.endInput().nativeElement.validity?.badInput) {
      endDate.setErrors(messageError('validation.invalid'));
    }
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const v = this.form.getRawValue();
    const days = { startDate: v.startDate, ...(v.endDate ? { endDate: v.endDate } : {}) };
    const input: TimeOffInput =
      v.who === 'daysOff'
        ? { wholeBranch: true, name: v.name.trim(), ...days }
        : { teacherId: (v.person as AbsencePerson).id, ...days };
    this.busy(true);
    this.error.set(null);
    this.api.addTimeOff(this.data.branchId, input).subscribe({
      next: () => this.ref.close(v.who!),
      error: (e: ApiError) => {
        this.busy(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
          if (endDate.errors?.['api']?.code === 'validation.out_of_range') {
            endDate.setErrors(messageError(END_BEFORE_START));
          }
        } else if (e.code === 'iep.absences.not_teacher') {
          person.setErrors(messageError(schedulingErrorKey(e)!));
        } else {
          this.error.set(schedulingErrorKey(e));
        }
      },
    });
  }

  /** Stays open while it is being saved, so that the list behind it learns of it. */
  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
