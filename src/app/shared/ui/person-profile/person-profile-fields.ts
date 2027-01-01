import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { DateField } from '../date-field/date-field';
import { FormField } from '../form-field/form-field';
import { TextLangDirective } from '../../directives/text-lang.directive';

/** The profile fields every person shares, whatever their role (teachers plan T1). */
export interface PersonProfile {
  fullNameEn: string | null;
  gender: 'Male' | 'Female' | null;
  employeeCode: string | null;
  nationalId: string | null;
  jobTitle: string | null;
  qualification: string | null;
  hireDate: string | null;
}

export type PersonProfileForm = FormGroup<{
  fullNameEn: FormControl<string>;
  gender: FormControl<'Male' | 'Female' | ''>;
  employeeCode: FormControl<string>;
  nationalId: FormControl<string>;
  jobTitle: FormControl<string>;
  qualification: FormControl<string>;
  hireDate: FormControl<string>;
}>;

export function personProfileForm(): PersonProfileForm {
  const text = (max: number) =>
    new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
  return new FormGroup({
    fullNameEn: text(200),
    gender: new FormControl<'Male' | 'Female' | ''>('', { nonNullable: true }),
    employeeCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9-]*$/)],
    }),
    nationalId: text(20),
    jobTitle: text(100),
    qualification: text(200),
    hireDate: new FormControl('', { nonNullable: true }),
  });
}

export function personProfileValue(form: PersonProfileForm): PersonProfile {
  const v = form.getRawValue();
  const clean = (s: string) => s.trim() || null;
  return {
    fullNameEn: clean(v.fullNameEn),
    gender: v.gender || null,
    employeeCode: clean(v.employeeCode)?.toUpperCase() ?? null,
    nationalId: clean(v.nationalId),
    jobTitle: clean(v.jobTitle),
    qualification: clean(v.qualification),
    hireDate: v.hireDate || null,
  };
}

export function resetPersonProfile(
  form: PersonProfileForm,
  profile: PersonProfile | null | undefined,
): void {
  form.reset({
    fullNameEn: profile?.fullNameEn ?? '',
    gender: profile?.gender ?? '',
    employeeCode: profile?.employeeCode ?? '',
    nationalId: profile?.nationalId ?? '',
    jobTitle: profile?.jobTitle ?? '',
    qualification: profile?.qualification ?? '',
    hireDate: profile?.hireDate ?? '',
  });
}

/**
 * The shared profile fields inside a parent form (`formGroupName` is not needed: pass the group). Ids are prefixed
 * with `profile-` so they never clash with the parent form's own fields.
 */
@Component({
  selector: 'app-person-profile-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DateField,
    FormField,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <div class="form-grid" [formGroup]="group()">
      <app-form-field
        [label]="'profile.fullNameEn' | transloco"
        for="profile-fullNameEn"
        [control]="group().controls.fullNameEn"
      >
        <mat-form-field
          ><input
            matInput
            id="profile-fullNameEn"
            formControlName="fullNameEn"
            dir="ltr"
            lang="en"
            autocomplete="off"
        /></mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'profile.gender' | transloco"
        for="profile-gender"
        [control]="group().controls.gender"
      >
        <mat-form-field>
          <mat-select
            id="profile-gender"
            aria-labelledby="profile-gender-label"
            formControlName="gender"
          >
            <mat-option value="">{{ 'profile.genderUnset' | transloco }}</mat-option>
            <mat-option value="Male">{{ 'profile.male' | transloco }}</mat-option>
            <mat-option value="Female">{{ 'profile.female' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'profile.employeeCode' | transloco"
        for="profile-employeeCode"
        [hint]="'profile.employeeCodeHint' | transloco"
        [control]="group().controls.employeeCode"
      >
        <mat-form-field
          ><input
            matInput
            id="profile-employeeCode"
            formControlName="employeeCode"
            dir="ltr"
            autocomplete="off"
        /></mat-form-field>
      </app-form-field>
      @if (showPersonal()) {
        <app-form-field
          [label]="'profile.nationalId' | transloco"
          for="profile-nationalId"
          [control]="group().controls.nationalId"
        >
          <mat-form-field
            ><input
              matInput
              id="profile-nationalId"
              formControlName="nationalId"
              dir="ltr"
              autocomplete="off"
          /></mat-form-field>
        </app-form-field>
      }
      <app-form-field
        [label]="'profile.jobTitle' | transloco"
        for="profile-jobTitle"
        [control]="group().controls.jobTitle"
      >
        <mat-form-field
          ><input matInput id="profile-jobTitle" formControlName="jobTitle"
        /></mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'profile.qualification' | transloco"
        for="profile-qualification"
        [control]="group().controls.qualification"
      >
        <mat-form-field
          ><input matInput id="profile-qualification" formControlName="qualification"
        /></mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'profile.hireDate' | transloco"
        for="profile-hireDate"
        [control]="group().controls.hireDate"
      >
        <app-date-field inputId="profile-hireDate" formControlName="hireDate" />
      </app-form-field>
    </div>
  `,
})
export class PersonProfileFields {
  readonly group = input.required<PersonProfileForm>();
  /** The national id is personal data; hide it where it is not needed. */
  readonly showPersonal = input(true);
}
