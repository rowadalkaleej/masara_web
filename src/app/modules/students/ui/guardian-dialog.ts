import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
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
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DateField,
  FormField,
  ListSelect,
  Loaded,
  LocalPhonePipe,
  applyDefinitionErrors,
  localPhone,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
import { StudentsApi } from '../data-access/students.api';
import {
  Gender,
  GuardianItem,
  GuardianLinkInput,
  GuardianRelation,
  ID_TYPES,
  ParentAccount,
  ParentAccountInput,
  ParentChild,
  RELATIONS,
} from '../data-access/models';
import { choiceName, listChoices } from './list-choices';
import { nationalityList } from './student-form';
import {
  AddressFields,
  NameFields,
  LocalPairPipe,
  StudentNamePipe,
  addressForm,
  addressValue,
  nameForm,
  resetAddress,
  resetName,
  studentsErrorKey,
} from './student-ui';

/** What a guardian add or edit sends: an existing user, or a new parent, and the link to the student. */
export interface GuardianDraft {
  userId: string | null;
  parent: ParentAccountInput | null;
  link: GuardianLinkInput;
  /** For lists before the student exists (the register stepper). */
  displayName: string;
}

export interface GuardianDialogData {
  branchId: string;
  guardian?: GuardianItem;
  /** Ids already linked, so the same parent is not added twice. */
  linkedUserIds: string[];
  save: (draft: GuardianDraft) => Observable<unknown>;
}

const RELATION_DEGREE: Record<GuardianRelation, number> = {
  Father: 1,
  Mother: 1,
  Grandfather: 2,
  Grandmother: 2,
  Brother: 2,
  Sister: 2,
  Uncle: 3,
  Aunt: 3,
  Other: 4,
};

function parentForm() {
  const t = (max: number) =>
    new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
  return new FormGroup({
    nameAr: nameForm(false),
    nameEn: nameForm(false),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(256)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(32)],
    }),
    gender: new FormControl<Gender | ''>('', { nonNullable: true }),
    nationalId: t(20),
    idType: new FormControl('NationalId', { nonNullable: true }),
    idIssueDate: new FormControl('', { nonNullable: true }),
    idExpiryDate: new FormControl('', { nonNullable: true }),
    nationalityId: new FormControl<string | null>(null),
    occupation: t(100),
    employer: t(100),
    educationLevelId: new FormControl<string | null>(null),
    alternatePhone: t(32),
    homePhone: t(32),
    workPhone: t(32),
    preferredLanguage: new FormControl('ar', { nonNullable: true }),
    address: addressForm(),
  });
}

function linkForm() {
  return new FormGroup({
    relation: new FormControl<GuardianRelation>('Father', { nonNullable: true }),
    relationOther: new FormControl('', { nonNullable: true }),
    kinshipDegree: new FormControl<number | null>(1, [Validators.min(1), Validators.max(4)]),
    hasAccess: new FormControl(true, { nonNullable: true }),
    isPrimary: new FormControl(false, { nonNullable: true }),
    isLegalGuardian: new FormControl(false, { nonNullable: true }),
    isEmergencyContact: new FormControl(false, { nonNullable: true }),
    livesWithStudent: new FormControl<boolean | null>(true),
    isAlive: new FormControl(true, { nonNullable: true }),
  });
}

/**
 * Adds or edits a guardian (S2, S6, F4). A new guardian is first looked up by ID number or phone: a parent already
 * in the system is linked as is (with "already parent of" shown), so a brother's file brings the same family.
 * Otherwise the parent's person fields are entered; email and phone are required (F2).
 */
@Component({
  selector: 'app-guardian-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    DateField,
    FormField,
    ListSelect,
    LocalPhonePipe,
    LocalPairPipe,
    StudentNamePipe,
    NameFields,
    AddressFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.guardian ? 'students.guardians.edit' : 'students.guardians.add') | transloco }}
      @if (data.guardian; as g) {
        · <bdi>{{ g.parent.fullName }}</bdi>
      }
    </h2>
    <form (submit)="$event.preventDefault(); submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (!data.guardian && mode() === 'find') {
          <p class="muted">{{ 'students.guardians.findHint' | transloco }}</p>
          <div class="form-grid" [formGroup]="find">
            <app-form-field
              [label]="'students.guardians.findNationalId' | transloco"
              for="find-nid"
            >
              <mat-form-field>
                <input
                  matInput
                  id="find-nid"
                  formControlName="nationalId"
                  dir="ltr"
                  autocomplete="off"
                />
              </mat-form-field>
            </app-form-field>
            <app-form-field [label]="'students.guardians.findPhone' | transloco" for="find-phone">
              <mat-form-field>
                <input
                  matInput
                  id="find-phone"
                  formControlName="phone"
                  dir="ltr"
                  autocomplete="off"
                />
              </mat-form-field>
            </app-form-field>
          </div>
          <div class="row">
            <button matButton="outlined" type="button" (click)="lookUp()" [appWaits]="busy()">
              {{ 'students.guardians.findButton' | transloco }}
            </button>
            <button matButton type="button" (click)="startNew()">
              {{ 'students.guardians.newParent' | transloco }}
            </button>
          </div>
          @if (notFound()) {
            <p role="status" class="muted">{{ 'students.guardians.notFound' | transloco }}</p>
          }
        }
        @if (existing(); as p) {
          <div class="alert alert-info" role="status">
            <strong
              ><bdi>{{ p.fullName }}</bdi></strong
            >
            <span dir="ltr">{{ p.phone | localPhone }}</span>
            @if (existingChildren().length) {
              <div>
                {{ 'students.guardians.alreadyParentOf' | transloco }}
                @for (c of existingChildren(); track c.studentId) {
                  <span class="chip"
                    ><bdi>{{ c | studentName }}</bdi> ·
                    <bdi>{{ c | localPair: 'branch' }}</bdi></span
                  >
                }
              </div>
            }
          </div>
        }
        @if (staffAccount()) {
          <p class="alert alert-info" role="status">
            {{ 'students.guardians.staffAccount' | transloco }}
          </p>
        }
        @if (mode() === 'new' || (data.guardian && !staffAccount())) {
          <h3 class="section">{{ 'students.guardians.person' | transloco }}</h3>
          <div class="grid" [formGroup]="parent">
            <app-name-fields
              [group]="parent.controls.nameAr"
              [legend]="'students.fields.nameAr' | transloco"
              prefix="parent-nameAr"
            />
            <app-name-fields
              [group]="parent.controls.nameEn"
              [legend]="'students.fields.nameEn' | transloco"
              prefix="parent-nameEn"
              textDir="ltr"
            />
            <div class="form-grid">
              <app-form-field
                [label]="'students.guardians.email' | transloco"
                for="parent-email"
                [required]="true"
                [control]="parent.controls.email"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="parent-email"
                    type="email"
                    formControlName="email"
                    dir="ltr"
                    autocomplete="off"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.guardians.phone' | transloco"
                for="parent-phone"
                [required]="true"
                [hint]="'students.guardians.phoneHint' | transloco"
                [control]="parent.controls.phone"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="parent-phone"
                    formControlName="phone"
                    dir="ltr"
                    autocomplete="off"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field [label]="'students.fields.gender' | transloco" for="parent-gender">
                <mat-form-field>
                  <mat-select
                    id="parent-gender"
                    aria-labelledby="parent-gender-label"
                    formControlName="gender"
                  >
                    <mat-option value="">—</mat-option>
                    <mat-option value="Male">{{ 'profile.male' | transloco }}</mat-option>
                    <mat-option value="Female">{{ 'profile.female' | transloco }}</mat-option>
                  </mat-select>
                </mat-form-field>
              </app-form-field>
              <app-form-field [label]="'students.fields.idType' | transloco" for="parent-idType">
                <mat-form-field>
                  <mat-select
                    id="parent-idType"
                    aria-labelledby="parent-idType-label"
                    formControlName="idType"
                  >
                    @for (t of idTypes; track t) {
                      <mat-option [value]="t">{{ 'students.idTypes.' + t | transloco }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.fields.idNumber' | transloco"
                for="parent-nationalId"
                [control]="parent.controls.nationalId"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="parent-nationalId"
                    formControlName="nationalId"
                    dir="ltr"
                    autocomplete="off"
                  />
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.fields.idIssueDate' | transloco"
                for="parent-idIssueDate"
                [control]="parent.controls.idIssueDate"
              >
                <app-date-field inputId="parent-idIssueDate" formControlName="idIssueDate" />
              </app-form-field>
              <app-form-field
                [label]="'students.fields.idExpiryDate' | transloco"
                for="parent-idExpiryDate"
                [control]="parent.controls.idExpiryDate"
              >
                <app-date-field
                  inputId="parent-idExpiryDate"
                  formControlName="idExpiryDate"
                  [min]="parent.controls.idIssueDate.value"
                />
              </app-form-field>
              <app-form-field
                [label]="'students.fields.nationality' | transloco"
                for="parent-nationality"
              >
                <app-list-select
                  inputId="parent-nationality"
                  formControlName="nationalityId"
                  [list]="choices.nationalityId"
                  [textOf]="nameOf()"
                  allText="—"
                />
              </app-form-field>
              <app-form-field
                [label]="'students.guardians.occupation' | transloco"
                for="parent-occupation"
              >
                <mat-form-field
                  ><input matInput id="parent-occupation" formControlName="occupation"
                /></mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.guardians.employer' | transloco"
                for="parent-employer"
              >
                <mat-form-field
                  ><input matInput id="parent-employer" formControlName="employer"
                /></mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'students.guardians.educationLevel' | transloco"
                for="parent-education"
              >
                <app-list-select
                  inputId="parent-education"
                  formControlName="educationLevelId"
                  [list]="choices.educationLevelId"
                  [textOf]="nameOf()"
                  allText="—"
                />
              </app-form-field>
              @for (f of phones; track f) {
                <app-form-field
                  [label]="'students.guardians.' + f | transloco"
                  [for]="'parent-' + f"
                >
                  <mat-form-field>
                    <input
                      matInput
                      [id]="'parent-' + f"
                      [formControlName]="f"
                      dir="ltr"
                      autocomplete="off"
                    />
                  </mat-form-field>
                </app-form-field>
              }
              <app-form-field
                [label]="'students.guardians.language' | transloco"
                for="parent-language"
              >
                <mat-form-field>
                  <mat-select
                    id="parent-language"
                    aria-labelledby="parent-language-label"
                    formControlName="preferredLanguage"
                  >
                    <mat-option value="ar">العربية</mat-option>
                    <mat-option value="en">English</mat-option>
                  </mat-select>
                </mat-form-field>
              </app-form-field>
            </div>
            <h4 class="sub">{{ 'students.sections.address' | transloco }}</h4>
            <app-address-fields [group]="parent.controls.address" prefix="parent-address" />
          </div>
        }
        @if (mode() !== 'find' || data.guardian) {
          <h3 class="section">{{ 'students.guardians.link' | transloco }}</h3>
          <div class="form-grid" [formGroup]="link">
            <app-form-field [label]="'students.guardians.relation' | transloco" for="link-relation">
              <mat-form-field>
                <mat-select
                  id="link-relation"
                  aria-labelledby="link-relation-label"
                  formControlName="relation"
                  (selectionChange)="relationChanged()"
                >
                  @for (r of relations; track r) {
                    <mat-option [value]="r">{{ 'students.relations.' + r | transloco }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </app-form-field>
            @if (link.controls.relation.value === 'Other') {
              <app-form-field
                [label]="'students.guardians.relationOther' | transloco"
                for="link-relationOther"
              >
                <mat-form-field
                  ><input matInput id="link-relationOther" formControlName="relationOther"
                /></mat-form-field>
              </app-form-field>
            }
            <app-form-field
              [label]="'students.guardians.kinshipDegree' | transloco"
              for="link-degree"
              [control]="link.controls.kinshipDegree"
            >
              <mat-form-field>
                <input
                  matInput
                  id="link-degree"
                  type="number"
                  min="1"
                  max="4"
                  formControlName="kinshipDegree"
                />
              </mat-form-field>
            </app-form-field>
          </div>
          <div class="checks" [formGroup]="link">
            <mat-checkbox formControlName="isPrimary">{{
              'students.guardians.isPrimary' | transloco
            }}</mat-checkbox>
            <mat-checkbox formControlName="hasAccess">{{
              'students.guardians.hasAccess' | transloco
            }}</mat-checkbox>
            <mat-checkbox formControlName="isLegalGuardian">{{
              'students.guardians.isLegalGuardian' | transloco
            }}</mat-checkbox>
            <mat-checkbox formControlName="isEmergencyContact">{{
              'students.guardians.isEmergencyContact' | transloco
            }}</mat-checkbox>
            <mat-checkbox
              [checked]="link.controls.livesWithStudent.value === true"
              (change)="link.controls.livesWithStudent.setValue($event.checked)"
              >{{ 'students.guardians.livesWithStudent' | transloco }}</mat-checkbox
            >
            <mat-checkbox formControlName="isAlive">{{
              'students.guardians.isAlive' | transloco
            }}</mat-checkbox>
          </div>
          @if (!isParent()) {
            <p class="muted">{{ 'students.guardians.othersHaveAccess' | transloco }}</p>
          }
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        @if (mode() !== 'find' || data.guardian) {
          <button matButton="filled" type="submit" [appWaits]="busy()">
            {{ 'common.save' | transloco }}
          </button>
        }
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .row,
    .checks {
      display: flex;
      gap: 8px 16px;
      flex-wrap: wrap;
      align-items: center;
    }
    .form-grid + .row {
      margin-block-start: 16px;
    }
    .grid {
      display: grid;
      gap: 12px;
    }
    .section {
      margin: 16px 0 8px;
      font-size: 15px;
    }
    .sub {
      margin: 0;
      font-size: 14px;
    }
    .chip {
      display: inline-block;
      margin-inline-start: 8px;
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--color-surface);
    }
  `,
})
export class GuardianDialog {
  private readonly api = inject(StudentsApi);
  private readonly ref = inject(MatDialogRef<GuardianDialog, boolean>);
  protected readonly data = inject<GuardianDialogData>(MAT_DIALOG_DATA);

  protected readonly mode = signal<'find' | 'existing' | 'new'>('find');
  protected readonly busy = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notFound = signal(false);
  protected readonly existing = signal<ParentAccount | null>(null);
  /** A staff member linked as a guardian: only the link is edited here (review fix C1). */
  protected readonly staffAccount = () => !!this.data.guardian?.parent.isStaff;
  protected readonly existingChildren = signal<ParentChild[]>([]);
  private readonly person = this.data.guardian?.parent.person;
  protected readonly choices = listChoices({
    nationalityId: {
      list: Loaded.now(() => nationalityList(this.api)),
      recorded: () => this.person?.nationalityId,
    },
    educationLevelId: {
      list: Loaded.now(() => this.api.educationLevels()),
      recorded: () => this.person?.educationLevelId,
    },
  });
  protected readonly nameOf = choiceName();
  protected readonly relations = RELATIONS;
  protected readonly idTypes = ID_TYPES;
  protected readonly phones = ['alternatePhone', 'homePhone', 'workPhone'] as const;

  protected readonly find = new FormGroup({
    nationalId: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true }),
  });
  protected readonly parent = parentForm();
  protected readonly link = linkForm();

  constructor() {
    staysOpenWhile(() => this.saving());
    for (const part of ['first', 'family'] as const) {
      this.parent.controls.nameAr.controls[part].addValidators(Validators.required);
    }
    const g = this.data.guardian;
    if (g) {
      this.mode.set('existing');
      this.fillParent(g.parent);
      this.link.reset({
        relation: g.relation,
        relationOther: g.relationOther ?? '',
        kinshipDegree: g.kinshipDegree,
        hasAccess: g.hasAccess,
        isPrimary: g.isPrimary,
        isLegalGuardian: g.isLegalGuardian,
        isEmergencyContact: g.isEmergencyContact,
        livesWithStudent: g.livesWithStudent,
        isAlive: g.isAlive,
      });
      this.syncAccess();
    }
  }

  protected isParent(): boolean {
    return ['Father', 'Mother'].includes(this.link.controls.relation.value);
  }

  protected relationChanged(): void {
    const r = this.link.controls.relation.value;
    this.link.controls.kinshipDegree.setValue(RELATION_DEGREE[r]);
    this.syncAccess();
  }

  /** F4: anyone other than the father or mother is recorded only as a guardian with access. */
  private syncAccess(): void {
    const access = this.link.controls.hasAccess;
    if (this.isParent()) {
      access.enable({ emitEvent: false });
    } else {
      access.setValue(true);
      access.disable({ emitEvent: false });
    }
  }

  protected lookUp(): void {
    const v = this.find.getRawValue();
    if (!v.nationalId.trim() && !v.phone.trim()) return;
    this.busy.set(true);
    this.notFound.set(false);
    this.api
      .findParent(this.data.branchId, {
        nationalId: v.nationalId.trim() || null,
        phone: v.phone.trim() || null,
      })
      .subscribe({
        next: (p) => {
          this.busy.set(false);
          if (this.data.linkedUserIds.includes(p.id)) {
            this.error.set('students.errors.parents.already_linked');
            return;
          }
          this.error.set(null);
          this.existing.set(p);
          this.mode.set('existing');
          this.api.parent(this.data.branchId, p.id).subscribe({
            next: (d) => this.existingChildren.set(d.children),
            error: () => this.existingChildren.set([]),
          });
        },
        error: (e: ApiError) => {
          this.busy.set(false);
          if (e.status === 404) {
            this.notFound.set(true);
            this.startNew();
          } else {
            this.error.set(studentsErrorKey(e));
          }
        },
      });
  }

  protected startNew(): void {
    const v = this.find.getRawValue();
    this.existing.set(null);
    if (v.phone && !this.parent.controls.phone.value)
      this.parent.controls.phone.setValue(v.phone.trim());
    if (v.nationalId && !this.parent.controls.nationalId.value) {
      this.parent.controls.nationalId.setValue(v.nationalId.trim());
    }
    this.mode.set('new');
  }

  private fillParent(p: ParentAccount): void {
    const person = p.person;
    resetName(this.parent.controls.nameAr, {
      first: person.firstNameAr,
      father: person.fatherNameAr,
      grandfather: person.grandfatherNameAr,
      family: person.familyNameAr,
    });
    resetName(this.parent.controls.nameEn, {
      first: person.firstNameEn,
      father: person.fatherNameEn,
      grandfather: person.grandfatherNameEn,
      family: person.familyNameEn,
    });
    resetAddress(this.parent.controls.address, person.address);
    this.parent.patchValue({
      email: p.email,
      phone: localPhone(p.phone),
      gender: p.gender ?? '',
      nationalId: p.nationalId ?? '',
      idType: person.idType ?? 'NationalId',
      idIssueDate: person.idIssueDate ?? '',
      idExpiryDate: person.idExpiryDate ?? '',
      nationalityId: person.nationalityId,
      occupation: p.occupation ?? '',
      employer: person.employer ?? '',
      educationLevelId: person.educationLevelId,
      alternatePhone: person.alternatePhone ?? '',
      homePhone: person.homePhone ?? '',
      workPhone: person.workPhone ?? '',
      preferredLanguage: p.preferredLanguage ?? 'ar',
    });
  }

  private parentValue(): ParentAccountInput {
    const v = this.parent.getRawValue();
    const c = (s: string) => s.trim() || null;
    const ar = v.nameAr;
    const en = v.nameEn;
    return {
      email: c(v.email),
      phone: c(v.phone),
      preferredLanguage: v.preferredLanguage || null,
      gender: v.gender || null,
      nationalId: c(v.nationalId),
      occupation: c(v.occupation),
      person: {
        firstNameAr: c(ar.first),
        fatherNameAr: c(ar.father),
        grandfatherNameAr: c(ar.grandfather),
        familyNameAr: c(ar.family),
        firstNameEn: c(en.first),
        fatherNameEn: c(en.father),
        grandfatherNameEn: c(en.grandfather),
        familyNameEn: c(en.family),
        nationalityId: v.nationalityId,
        idType: v.idType || null,
        idIssueDate: v.idIssueDate || null,
        idExpiryDate: v.idExpiryDate || null,
        employer: c(v.employer),
        educationLevelId: v.educationLevelId,
        alternatePhone: c(v.alternatePhone),
        homePhone: c(v.homePhone),
        workPhone: c(v.workPhone),
        address: addressValue(this.parent.controls.address),
      },
    };
  }

  private linkValue(): GuardianLinkInput {
    const v = this.link.getRawValue();
    return {
      relation: v.relation,
      relationOther: v.relation === 'Other' ? v.relationOther.trim() || null : null,
      kinshipDegree: v.kinshipDegree,
      hasAccess: this.isParent() ? v.hasAccess : true,
      isPrimary: v.isPrimary,
      isLegalGuardian: v.isLegalGuardian,
      isEmergencyContact: v.isEmergencyContact,
      livesWithStudent: v.livesWithStudent,
      isAlive: v.isAlive,
      priority: null,
    };
  }

  protected submit(): void {
    const withParent = this.mode() === 'new' || (!!this.data.guardian && !this.staffAccount());
    if (withParent) {
      this.parent.markAllAsTouched();
      if (this.parent.invalid) return;
    }
    const parent = withParent ? this.parentValue() : null;
    const existing = this.existing();
    const name = existing
      ? existing.fullName
      : [parent?.person.firstNameAr, parent?.person.fatherNameAr, parent?.person.familyNameAr]
          .filter(Boolean)
          .join(' ');
    const draft: GuardianDraft = {
      userId: this.data.guardian?.userId ?? existing?.id ?? null,
      parent,
      link: this.linkValue(),
      displayName: this.data.guardian?.parent.fullName ?? name,
    };
    this.setSaving(true);
    this.error.set(null);
    this.data.save(draft).subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.setSaving(false);
        if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.parent, e)[0] ?? 'validation.failed');
        } else {
          this.error.set(studentsErrorKey(e));
        }
      },
    });
  }

  private setSaving(saving: boolean): void {
    this.busy.set(saving);
    this.saving.set(saving);
  }
}
