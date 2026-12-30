import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DateField,
  FormField,
  ListSelect,
  Loaded,
  LoadedView,
  SectionTitle,
  localName,
  translationChanges,
} from '@shared';
import { shareReplay } from 'rxjs';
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
  NameFields,
  addressForm,
  addressValue,
  nameForm,
  nameValue,
  resetAddress,
  resetName,
} from './student-ui';

const lists = new WeakMap<StudentsApi, ReturnType<StudentsApi['nationalities']>>();

/** The nationalities list (S17), loaded once per app session. A failure is not kept: whoever asks next loads it again. */
export function nationalityList(api: StudentsApi) {
  const list = lists.get(api) ?? api.nationalities().pipe(shareReplay(1));
  lists.set(api, list);
  return list;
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

/** Takes what the student has now, but leaves what somebody typed. */
export function followStudentForm(form: StudentForm, s: StudentDetails): void {
  const typed = typedIn(form).map((control) => ({ control, value: control.value as unknown }));
  resetStudentForm(form, s);
  for (const { control, value } of typed) {
    control.setValue(value);
    control.markAsDirty();
  }
}

/** The single fields in it that somebody changed. */
function typedIn(control: AbstractControl): AbstractControl[] {
  if (!control.dirty) return [];
  return control instanceof FormGroup
    ? Object.values(control.controls).flatMap(typedIn)
    : [control];
}

/** An entry of the list of nationalities. One that is no longer active is there for the student who has it. */
type Country = Omit<NamedItem, 'code'> & { isInactive?: true };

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

/** The plain texts of some sections, in the order in which the form and the file show them. */
export const BIRTH_FIELDS = ['birthCity', 'birthRegion', 'race'] as const;
export const CONTACT_FIELDS = ['mobile', 'homePhone', 'workPhone', 'email', 'poBox'] as const;
/** Their characters run from left to right. */
export const LTR_FIELDS: readonly string[] = [
  'mobile',
  'homePhone',
  'workPhone',
  'email',
  'poBox',
  'passportNumber',
  'noorUsername',
];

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
    DateField,
    FormField,
    NameFields,
    AddressFields,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    ListSelect,
    SectionTitle,
  ],
  template: `
    <div class="sections" [formGroup]="form()">
      <h3 class="section" [appSectionTitle]="'students.sections.name' | transloco">
        {{ 'students.sections.name' | transloco }}
      </h3>
      <app-name-fields
        [group]="form().controls.nameAr"
        [legend]="'students.fields.nameAr' | transloco"
        prefix="nameAr"
        [hasPreview]="hasNamePreview()"
      />
      <app-name-fields
        [group]="form().controls.nameEn"
        [legend]="'students.fields.nameEn' | transloco"
        prefix="nameEn"
        [hasPreview]="hasNamePreview()"
        textDir="ltr"
      />

      <h3 class="section" [appSectionTitle]="'students.sections.identity' | transloco">
        {{ 'students.sections.identity' | transloco }}
      </h3>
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
          <app-list-select
            inputId="nationalityId"
            formControlName="nationalityId"
            [list]="nationalityChoices"
            [textOf]="countryName()"
          />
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
          <app-date-field inputId="idIssueDate" formControlName="idIssueDate" />
        </app-form-field>
        <app-form-field [label]="'students.fields.idExpiryDate' | transloco" for="idExpiryDate">
          <app-date-field inputId="idExpiryDate" formControlName="idExpiryDate" />
        </app-form-field>
        <app-form-field
          [label]="'students.fields.dateOfBirth' | transloco"
          for="dateOfBirth"
          [required]="true"
          [control]="form().controls.dateOfBirth"
        >
          <app-date-field inputId="dateOfBirth" formControlName="dateOfBirth" [showHijri]="true" />
        </app-form-field>
        <app-form-field [label]="'students.fields.birthCountry' | transloco" for="birthCountryId">
          <mat-form-field>
            <mat-select
              id="birthCountryId"
              aria-labelledby="birthCountryId-label"
              formControlName="birthCountryId"
            >
              <mat-option value="">—</mat-option>
              @for (n of countryChoices.value(); track n.id) {
                <mat-option [value]="n.id">{{ countryName()(n) }}</mat-option>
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

      <h3 class="section" [appSectionTitle]="'students.sections.passport' | transloco">
        {{ 'students.sections.passport' | transloco }}
      </h3>
      <div class="form-grid">
        <ng-container *ngTemplateOutlet="textField; context: { $implicit: 'passportNumber' }" />
        <ng-container *ngTemplateOutlet="textField; context: { $implicit: 'passportIssuePlace' }" />
        <app-form-field
          [label]="'students.fields.passportIssueDate' | transloco"
          for="passportIssueDate"
        >
          <app-date-field inputId="passportIssueDate" formControlName="passportIssueDate" />
        </app-form-field>
        <app-form-field
          [label]="'students.fields.passportExpiryDate' | transloco"
          for="passportExpiryDate"
        >
          <app-date-field inputId="passportExpiryDate" formControlName="passportExpiryDate" />
        </app-form-field>
      </div>

      <h3 class="section" [appSectionTitle]="'students.sections.contact' | transloco">
        {{ 'students.sections.contact' | transloco }}
      </h3>
      <div class="form-grid">
        @for (f of contactFields; track f) {
          <ng-container *ngTemplateOutlet="textField; context: { $implicit: f }" />
        }
      </div>
      <h4 class="sub">{{ 'students.sections.address' | transloco }}</h4>
      <app-address-fields [group]="form().controls.address" prefix="student-address" />

      <h3 class="section" [appSectionTitle]="'students.sections.noor' | transloco">
        {{ 'students.sections.noor' | transloco }}
      </h3>
      <div class="form-grid">
        @for (f of noorFields; track f) {
          <ng-container *ngTemplateOutlet="textField; context: { $implicit: f }" />
        }
      </div>

      <h3 class="section" [appSectionTitle]="'students.sections.social' | transloco">
        {{ 'students.sections.social' | transloco }}
      </h3>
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
          <app-date-field inputId="researchDate" formControlName="researchDate" />
        </app-form-field>
      </div>
      <mat-checkbox
        [checked]="form().controls.hasFriendsOfSameAge.value === true"
        (change)="setHasFriends($event.checked)"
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
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  readonly form = input.required<StudentForm>();
  /** What is recorded of the student. Each field goes on to offer its own entry, also one that is no longer active. */
  readonly recorded = input<Pick<StudentDetails, 'nationalityId' | 'birthCountryId'> | null>(null);
  /** The student number preview under the ID ("RA" + ID, S18); empty to hide it. */
  readonly numberPrefix = input<string>('');
  /** Off where the title of the page has the name. */
  readonly hasNamePreview = input(true);

  private readonly nationalities = Loaded.now(() => nationalityList(this.api));
  /** The ids that are recorded but not in the list, as one text: another student with the same ones asks for nothing new. */
  private readonly inactiveIds = computed(() => {
    const active = this.nationalities.value();
    const { nationalityId, birthCountryId } = this.recorded() ?? {};
    return active
      ? [...new Set([nationalityId, birthCountryId])]
          .filter((id) => id && !active.some((n) => n.id === id))
          .join()
      : '';
  });
  private readonly inactive = Loaded.following(() =>
    this.inactiveIds() ? this.api.listNames(this.inactiveIds().split(',')) : null,
  );
  protected readonly nationalityChoices = this.choicesWith(() => this.recorded()?.nationalityId);
  protected readonly countryChoices = this.choicesWith(() => this.recorded()?.birthCountryId);
  protected readonly countryName = computed(() => {
    this.translations();
    const language = this.language.code();
    return ({ nameAr, nameEn, isInactive }: Country): string => {
      if (!isInactive) return localName(language, nameAr, nameEn);
      const name =
        localName(language, nameAr, nameEn) ||
        this.transloco.translate<string>('audit.nameUnavailable');
      return this.transloco.translate<string>('students.fields.inactiveEntry', { name });
    };
  });
  protected readonly idTypes = ID_TYPES;
  protected readonly languages = LANGUAGES;
  protected readonly birthFields = BIRTH_FIELDS;
  protected readonly contactFields = CONTACT_FIELDS;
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
  protected readonly ltrFields = LTR_FIELDS;

  /** The active entries, and the recorded one when it is none of them, once its name was read or could not be. */
  private choicesWith(recorded: () => string | null | undefined): LoadedView<readonly Country[]> {
    return this.nationalities.map((active) => {
      const id = recorded();
      if (!id || active.some((n) => n.id === id) || this.inactive.loading()) return active;
      const named = this.inactive.value()?.find((n) => n.id === id);
      return [...active, { nameAr: '', nameEn: '', ...named, id, isInactive: true }];
    });
  }

  protected setHasFriends(value: boolean): void {
    const control = this.form().controls.hasFriendsOfSameAge;
    control.setValue(value);
    control.markAsDirty();
  }

  protected asText(f: string): TextKey {
    return f as TextKey;
  }

  protected numberHint(): string {
    const id = this.form().controls.idNumber.value.trim();
    return this.numberPrefix() && id ? `${this.numberPrefix()}${id.toUpperCase()}` : '';
  }
}
