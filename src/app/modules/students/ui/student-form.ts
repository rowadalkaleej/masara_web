import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe } from '@shared';
import { catchError, of, shareReplay } from 'rxjs';
import { StudentsApi } from '../data-access/students.api';
import {
  Gender,
  ID_TYPES,
  IdType,
  LANGUAGES,
  NamedItem,
  StudentDetails,
  StudentInput,
} from '../data-access/models';
import {
  AddressFields,
  HijriPipe,
  NameFields,
  addressForm,
  addressValue,
  nameForm,
  nameValue,
  resetAddress,
  resetName,
} from './student-ui';

let nationalities$: ReturnType<StudentsApi['nationalities']> | null = null;

/** The nationalities list (S17), loaded once per app session. */
export function nationalityList(api: StudentsApi) {
  nationalities$ ??= api.nationalities().pipe(
    catchError(() => of([] as NamedItem[])),
    shareReplay(1),
  );
  return nationalities$;
}

const text = (max: number) =>
  new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });

/** Section 1 of fields.md: the student's personal data, all kept (S13). */
export function studentForm() {
  return new FormGroup({
    nameAr: nameForm(false),
    nameEn: nameForm(false),
    gender: new FormControl<Gender | ''>('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    nationalityId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    idType: new FormControl<IdType>('NationalId', { nonNullable: true }),
    idNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,20}$/)],
    }),
    idIssueDate: new FormControl('', { nonNullable: true }),
    idExpiryDate: new FormControl('', { nonNullable: true }),
    passportNumber: text(20),
    passportIssuePlace: text(100),
    passportIssueDate: new FormControl('', { nonNullable: true }),
    passportExpiryDate: new FormControl('', { nonNullable: true }),
    dateOfBirth: new FormControl('', { nonNullable: true, validators: Validators.required }),
    birthCity: text(100),
    birthRegion: text(100),
    birthCountryId: new FormControl('', { nonNullable: true }),
    primaryLanguage: new FormControl('Arabic', { nonNullable: true }),
    primaryLanguageOther: text(100),
    race: text(100),
    mobile: text(32),
    homePhone: text(32),
    workPhone: text(32),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.email, Validators.maxLength(256)],
    }),
    poBox: text(30),
    address: addressForm(),
    priorSchooling: text(100),
    noorUsername: text(100),
    noorEducationOffice: text(100),
    noorStudySystem: text(100),
    noorFileStatus: text(100),
    noorRecordStatus: text(100),
    livesWith: text(100),
    siblingOrder: new FormControl<number | null>(null, [Validators.min(1), Validators.max(30)]),
    previousEnvironment: text(1000),
    currentEnvironment: text(1000),
    hasFriendsOfSameAge: new FormControl<boolean | null>(null),
    leisureActivities: text(500),
    interestsAndHobbies: text(1000),
    guardianObservations: text(1000),
    socialWorkerObservations: text(1000),
    researcherName: text(100),
    researchDate: new FormControl('', { nonNullable: true }),
    notes: text(2000),
  });
}

export type StudentForm = ReturnType<typeof studentForm>;

/** The Arabic first and family names are required (the API's rule). */
export function requireArabicName(form: StudentForm): void {
  for (const part of ['first', 'family'] as const) {
    form.controls.nameAr.controls[part].addValidators(Validators.required);
    form.controls.nameAr.controls[part].updateValueAndValidity({ emitEvent: false });
  }
}

export function studentValue(form: StudentForm): StudentInput {
  const v = form.getRawValue();
  const c = (s: string) => s.trim() || null;
  const d = (s: string) => s || null;
  const activities = v.leisureActivities
    .split(/[,،\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    nameAr: nameValue(form.controls.nameAr),
    nameEn: nameValue(form.controls.nameEn),
    gender: v.gender || null,
    nationalityId: v.nationalityId || null,
    idType: v.idType,
    idNumber: c(v.idNumber),
    idIssueDate: d(v.idIssueDate),
    idExpiryDate: d(v.idExpiryDate),
    passport: {
      number: c(v.passportNumber),
      issuePlace: c(v.passportIssuePlace),
      issueDate: d(v.passportIssueDate),
      expiryDate: d(v.passportExpiryDate),
    },
    dateOfBirth: d(v.dateOfBirth),
    birthCity: c(v.birthCity),
    birthRegion: c(v.birthRegion),
    birthCountryId: v.birthCountryId || null,
    primaryLanguage: v.primaryLanguage || null,
    primaryLanguageOther: v.primaryLanguage === 'Other' ? c(v.primaryLanguageOther) : null,
    race: c(v.race),
    mobile: c(v.mobile),
    homePhone: c(v.homePhone),
    workPhone: c(v.workPhone),
    email: c(v.email),
    poBox: c(v.poBox),
    address: addressValue(form.controls.address),
    priorSchooling: c(v.priorSchooling),
    social: {
      livesWith: c(v.livesWith),
      siblingOrder: v.siblingOrder,
      previousEnvironment: c(v.previousEnvironment),
      currentEnvironment: c(v.currentEnvironment),
      hasFriendsOfSameAge: v.hasFriendsOfSameAge,
      leisureActivities: activities.length ? activities : null,
      interestsAndHobbies: c(v.interestsAndHobbies),
      guardianObservations: c(v.guardianObservations),
      socialWorkerObservations: c(v.socialWorkerObservations),
      researcherName: c(v.researcherName),
      researchDate: d(v.researchDate),
    },
    noor: {
      username: c(v.noorUsername),
      educationOffice: c(v.noorEducationOffice),
      studySystem: c(v.noorStudySystem),
      fileStatus: c(v.noorFileStatus),
      recordStatus: c(v.noorRecordStatus),
    },
    notes: c(v.notes),
  };
}

export function resetStudentForm(form: StudentForm, s: StudentDetails): void {
  resetName(form.controls.nameAr, s.nameAr);
  resetName(form.controls.nameEn, s.nameEn);
  resetAddress(form.controls.address, s.address);
  form.patchValue({
    gender: s.gender,
    nationalityId: s.nationalityId ?? '',
    idType: s.idType,
    idNumber: s.idNumber,
    idIssueDate: s.idIssueDate ?? '',
    idExpiryDate: s.idExpiryDate ?? '',
    passportNumber: s.passport?.number ?? '',
    passportIssuePlace: s.passport?.issuePlace ?? '',
    passportIssueDate: s.passport?.issueDate ?? '',
    passportExpiryDate: s.passport?.expiryDate ?? '',
    dateOfBirth: s.dateOfBirth,
    birthCity: s.birthCity ?? '',
    birthRegion: s.birthRegion ?? '',
    birthCountryId: s.birthCountryId ?? '',
    primaryLanguage: s.primaryLanguage ?? '',
    primaryLanguageOther: s.primaryLanguageOther ?? '',
    race: s.race ?? '',
    mobile: s.mobile ?? '',
    homePhone: s.homePhone ?? '',
    workPhone: s.workPhone ?? '',
    email: s.email ?? '',
    poBox: s.poBox ?? '',
    priorSchooling: s.priorSchooling ?? '',
    noorUsername: s.noor?.username ?? '',
    noorEducationOffice: s.noor?.educationOffice ?? '',
    noorStudySystem: s.noor?.studySystem ?? '',
    noorFileStatus: s.noor?.fileStatus ?? '',
    noorRecordStatus: s.noor?.recordStatus ?? '',
    livesWith: s.social?.livesWith ?? '',
    siblingOrder: s.social?.siblingOrder ?? null,
    previousEnvironment: s.social?.previousEnvironment ?? '',
    currentEnvironment: s.social?.currentEnvironment ?? '',
    hasFriendsOfSameAge: s.social?.hasFriendsOfSameAge ?? null,
    leisureActivities: (s.social?.leisureActivities ?? []).join('، '),
    interestsAndHobbies: s.social?.interestsAndHobbies ?? '',
    guardianObservations: s.social?.guardianObservations ?? '',
    socialWorkerObservations: s.social?.socialWorkerObservations ?? '',
    researcherName: s.social?.researcherName ?? '',
    researchDate: s.social?.researchDate ?? '',
    notes: s.notes ?? '',
  });
}

type TextKey =
  | 'birthCity'
  | 'birthRegion'
  | 'race'
  | 'mobile'
  | 'homePhone'
  | 'workPhone'
  | 'email'
  | 'poBox'
  | 'priorSchooling'
  | 'passportNumber'
  | 'passportIssuePlace'
  | 'noorUsername'
  | 'noorEducationOffice'
  | 'noorStudySystem'
  | 'noorFileStatus'
  | 'noorRecordStatus';

/**
 * The personal-data fields of the student file, in sections. The ID fields are read-only when `lockId` is set (a
 * student's ID changes only through the code sent to the primary guardian, G3).
 */
@Component({
  selector: 'app-student-personal-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LocalNamePipe,
    NameFields,
    AddressFields,
    HijriPipe,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
  ],
  template: `
    <div class="sections" [formGroup]="form()">
      <app-name-fields
        [group]="form().controls.nameAr"
        [legend]="'students.fields.nameAr' | transloco"
        prefix="nameAr"
        [required]="true"
      />
      <app-name-fields
        [group]="form().controls.nameEn"
        [legend]="'students.fields.nameEn' | transloco"
        prefix="nameEn"
        dir="ltr"
      />
      <div class="form-grid">
        <app-form-field
          [label]="'students.fields.gender' | transloco"
          for="gender"
          [required]="true"
          [control]="form().controls.gender"
        >
          <mat-form-field>
            <mat-select id="gender" aria-labelledby="gender-label" formControlName="gender">
              <mat-option value="Male">{{ 'profile.male' | transloco }}</mat-option>
              <mat-option value="Female">{{ 'profile.female' | transloco }}</mat-option>
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.nationality' | transloco"
          for="nationalityId"
          [required]="true"
          [control]="form().controls.nationalityId"
        >
          <mat-form-field>
            <mat-select
              id="nationalityId"
              aria-labelledby="nationalityId-label"
              formControlName="nationalityId"
            >
              @for (n of nationalities(); track n.id) {
                <mat-option [value]="n.id">{{ n | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.idType' | transloco"
          for="idType"
          [control]="form().controls.idType"
        >
          <mat-form-field>
            <mat-select id="idType" aria-labelledby="idType-label" formControlName="idType">
              @for (t of idTypes; track t) {
                <mat-option [value]="t">{{ 'students.idTypes.' + t | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.idNumber' | transloco"
          for="idNumber"
          [required]="true"
          [hint]="numberHint()"
          [control]="form().controls.idNumber"
        >
          <mat-form-field>
            <input matInput id="idNumber" formControlName="idNumber" dir="ltr" autocomplete="off" />
          </mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.idIssueDate' | transloco" for="idIssueDate">
          <mat-form-field>
            <input matInput id="idIssueDate" type="date" formControlName="idIssueDate" />
          </mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.idExpiryDate' | transloco" for="idExpiryDate">
          <mat-form-field>
            <input matInput id="idExpiryDate" type="date" formControlName="idExpiryDate" />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.dateOfBirth' | transloco"
          for="dateOfBirth"
          [required]="true"
          [hint]="form().controls.dateOfBirth.value | hijri"
          [control]="form().controls.dateOfBirth"
        >
          <mat-form-field>
            <input matInput id="dateOfBirth" type="date" formControlName="dateOfBirth" />
          </mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.birthCountry' | transloco" for="birthCountryId">
          <mat-form-field>
            <mat-select
              id="birthCountryId"
              aria-labelledby="birthCountryId-label"
              formControlName="birthCountryId"
            >
              <mat-option value="">—</mat-option>
              @for (n of nationalities(); track n.id) {
                <mat-option [value]="n.id">{{ n | localName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        @for (f of birthFields; track f) {
          <ng-container *ngTemplateOutlet="textField; context: { $implicit: f }" />
        }
        <app-form-field
          [label]="'students.fields.primaryLanguage' | transloco"
          for="primaryLanguage"
        >
          <mat-form-field>
            <mat-select
              id="primaryLanguage"
              aria-labelledby="primaryLanguage-label"
              formControlName="primaryLanguage"
            >
              @for (l of languages; track l) {
                <mat-option [value]="l">{{ 'students.languages.' + l | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </app-form-field>
        @if (form().controls.primaryLanguage.value === 'Other') {
          <app-form-field
            [label]="'students.fields.primaryLanguageOther' | transloco"
            for="primaryLanguageOther"
          >
            <mat-form-field>
              <input matInput id="primaryLanguageOther" formControlName="primaryLanguageOther" />
            </mat-form-field>
          </app-form-field>
        }
      </div>

      <h3 class="section">{{ 'students.sections.passport' | transloco }}</h3>
      <div class="form-grid">
        <ng-container *ngTemplateOutlet="textField; context: { $implicit: 'passportNumber' }" />
        <ng-container *ngTemplateOutlet="textField; context: { $implicit: 'passportIssuePlace' }" />
        <app-form-field
          [label]="'students.fields.passportIssueDate' | transloco"
          for="passportIssueDate"
        >
          <mat-form-field>
            <input
              matInput
              id="passportIssueDate"
              type="date"
              formControlName="passportIssueDate"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.passportExpiryDate' | transloco"
          for="passportExpiryDate"
        >
          <mat-form-field>
            <input
              matInput
              id="passportExpiryDate"
              type="date"
              formControlName="passportExpiryDate"
            />
          </mat-form-field>
        </app-form-field>
      </div>

      <h3 class="section">{{ 'students.sections.contact' | transloco }}</h3>
      <div class="form-grid">
        @for (f of contactFields; track f) {
          <ng-container *ngTemplateOutlet="textField; context: { $implicit: f }" />
        }
      </div>
      <h4 class="sub">{{ 'students.sections.address' | transloco }}</h4>
      <app-address-fields [group]="form().controls.address" prefix="student-address" />

      <h3 class="section">{{ 'students.sections.noor' | transloco }}</h3>
      <div class="form-grid">
        @for (f of noorFields; track f) {
          <ng-container *ngTemplateOutlet="textField; context: { $implicit: f }" />
        }
      </div>

      <h3 class="section">{{ 'students.sections.social' | transloco }}</h3>
      <div class="form-grid">
        <app-form-field [label]="'students.fields.livesWith' | transloco" for="livesWith">
          <mat-form-field
            ><input matInput id="livesWith" formControlName="livesWith"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.siblingOrder' | transloco"
          for="siblingOrder"
          [control]="form().controls.siblingOrder"
        >
          <mat-form-field>
            <input
              matInput
              id="siblingOrder"
              type="number"
              min="1"
              max="30"
              formControlName="siblingOrder"
            />
          </mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.priorSchooling' | transloco" for="priorSchooling">
          <mat-form-field
            ><input matInput id="priorSchooling" formControlName="priorSchooling"
          /></mat-form-field>
        </app-form-field>
        <app-form-field
          [label]="'students.fields.leisureActivities' | transloco"
          for="leisureActivities"
          [hint]="'students.fields.leisureHint' | transloco"
        >
          <mat-form-field
            ><input matInput id="leisureActivities" formControlName="leisureActivities"
          /></mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.researcherName' | transloco" for="researcherName">
          <mat-form-field
            ><input matInput id="researcherName" formControlName="researcherName"
          /></mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.fields.researchDate' | transloco" for="researchDate">
          <mat-form-field
            ><input matInput id="researchDate" type="date" formControlName="researchDate"
          /></mat-form-field>
        </app-form-field>
      </div>
      <mat-checkbox
        [checked]="form().controls.hasFriendsOfSameAge.value === true"
        (change)="form().controls.hasFriendsOfSameAge.setValue($event.checked)"
        >{{ 'students.fields.hasFriendsOfSameAge' | transloco }}</mat-checkbox
      >
      <div class="form-grid wide">
        @for (f of longFields; track f) {
          <app-form-field [label]="'students.fields.' + f | transloco" [for]="f">
            <mat-form-field>
              <textarea matInput [id]="f" rows="2" [formControlName]="f"></textarea>
            </mat-form-field>
          </app-form-field>
        }
      </div>

      <ng-template #textField let-f>
        <app-form-field
          [label]="'students.fields.' + f | transloco"
          [for]="f"
          [control]="form().controls[asText(f)]"
        >
          <mat-form-field>
            <input
              matInput
              [id]="f"
              [formControlName]="f"
              [attr.dir]="ltrFields.includes(f) ? 'ltr' : null"
              [attr.type]="f === 'email' ? 'email' : null"
              autocomplete="off"
            />
          </mat-form-field>
        </app-form-field>
      </ng-template>
    </div>
  `,
  styles: `
    .sections {
      display: grid;
      gap: 16px;
    }
    .section {
      margin: 8px 0 0;
      font-size: 15px;
    }
    .sub {
      margin: 0;
      font-size: 14px;
      color: var(--color-text-secondary);
    }
    .wide {
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    }
  `,
})
export class StudentPersonalFields {
  private readonly api = inject(StudentsApi);
  readonly form = input.required<StudentForm>();
  /** The student number preview under the ID ("RA" + ID, S18); empty to hide it. */
  readonly numberPrefix = input<string>('');

  protected readonly nationalities = toSignal(nationalityList(this.api), { initialValue: [] });
  protected readonly idTypes = ID_TYPES;
  protected readonly languages = LANGUAGES;
  protected readonly birthFields = ['birthCity', 'birthRegion', 'race'] as const;
  protected readonly contactFields = [
    'mobile',
    'homePhone',
    'workPhone',
    'email',
    'poBox',
  ] as const;
  protected readonly noorFields = [
    'noorUsername',
    'noorEducationOffice',
    'noorStudySystem',
    'noorFileStatus',
    'noorRecordStatus',
  ] as const;
  protected readonly longFields = [
    'previousEnvironment',
    'currentEnvironment',
    'interestsAndHobbies',
    'guardianObservations',
    'socialWorkerObservations',
    'notes',
  ] as const;
  protected readonly ltrFields: readonly string[] = [
    'mobile',
    'homePhone',
    'workPhone',
    'email',
    'poBox',
    'passportNumber',
    'noorUsername',
  ];

  protected asText(f: string): TextKey {
    return f as TextKey;
  }

  protected numberHint(): string {
    const id = this.form().controls.idNumber.value.trim();
    return this.numberPrefix() && id ? `${this.numberPrefix()}${id.toUpperCase()}` : '';
  }
}
