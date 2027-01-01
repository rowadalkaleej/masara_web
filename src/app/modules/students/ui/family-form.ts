import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, TextLangDirective } from '@shared';
import { FamilyDetails, FamilyInput, GuardianItem } from '../data-access/models';
import { AddressFields, addressForm, addressValue, resetAddress } from './student-ui';

/** The family record's fields (S3, S5): card, head, address, size, housing, income, parents related, problems. */
export function familyForm() {
  const count = () => new FormControl<number | null>(null, [Validators.min(0), Validators.max(40)]);
  return new FormGroup({
    familyCardNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9]*$/)],
    }),
    headUserId: new FormControl('', { nonNullable: true }),
    address: addressForm(),
    membersCount: count(),
    sonsCount: count(),
    daughtersCount: count(),
    housingType: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
    incomeLevel: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
    parentsRelated: new FormControl<boolean | null>(null),
    parentsRelationText: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(100),
    }),
    hasFamilyProblems: new FormControl<boolean | null>(null),
  });
}

export type FamilyForm = ReturnType<typeof familyForm>;

export function familyValue(form: FamilyForm): FamilyInput {
  const v = form.getRawValue();
  const c = (s: string) => s.trim() || null;
  return {
    familyCardNumber: c(v.familyCardNumber),
    headUserId: v.headUserId || null,
    address: addressValue(form.controls.address),
    membersCount: v.membersCount,
    sonsCount: v.sonsCount,
    daughtersCount: v.daughtersCount,
    housingType: c(v.housingType),
    incomeLevel: c(v.incomeLevel),
    parentsRelated: v.parentsRelated,
    parentsRelationText: v.parentsRelated ? c(v.parentsRelationText) : null,
    hasFamilyProblems: v.hasFamilyProblems,
  };
}

/** True when nothing was entered (the stepper then leaves the family record as the API made it). */
export function familyIsEmpty(input: FamilyInput): boolean {
  const a = input.address;
  return (
    !input.familyCardNumber &&
    !input.headUserId &&
    !input.membersCount &&
    !input.sonsCount &&
    !input.daughtersCount &&
    !input.housingType &&
    !input.incomeLevel &&
    input.parentsRelated === null &&
    input.hasFamilyProblems === null &&
    (!a || Object.values(a).every((x) => !x))
  );
}

export function resetFamily(form: FamilyForm, f: FamilyDetails): void {
  resetAddress(form.controls.address, f.address);
  form.patchValue({
    familyCardNumber: f.familyCardNumber ?? '',
    headUserId: f.headUserId ?? '',
    membersCount: f.membersCount,
    sonsCount: f.sonsCount,
    daughtersCount: f.daughtersCount,
    housingType: f.housingType ?? '',
    incomeLevel: f.incomeLevel ?? '',
    parentsRelated: f.parentsRelated,
    parentsRelationText: f.parentsRelationText ?? '',
    hasFamilyProblems: f.hasFamilyProblems,
  });
}

@Component({
  selector: 'app-family-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    AddressFields,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    TextLangDirective,
  ],
  template: `
    <div class="grid" [formGroup]="form()">
      <div class="form-grid">
        <app-form-field
          [label]="'students.family.cardNumber' | transloco"
          for="family-card"
          [control]="form().controls.familyCardNumber"
        >
          <mat-form-field>
            <input
              matInput
              id="family-card"
              formControlName="familyCardNumber"
              dir="ltr"
              autocomplete="off"
            />
          </mat-form-field>
        </app-form-field>
        @if (guardians().length) {
          <app-form-field [label]="'students.family.head' | transloco" for="family-head">
            <mat-form-field>
              <mat-select
                id="family-head"
                aria-labelledby="family-head-label"
                formControlName="headUserId"
              >
                <mat-option value="">—</mat-option>
                @for (g of guardians(); track g.userId) {
                  <mat-option [value]="g.userId"
                    ><bdi>{{ g.parent.fullName }}</bdi></mat-option
                  >
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
        }
        @for (f of counts; track f) {
          <app-form-field
            [label]="'students.family.' + f | transloco"
            [for]="'family-' + f"
            [control]="form().controls[f]"
          >
            <mat-form-field>
              <input
                matInput
                [id]="'family-' + f"
                type="number"
                min="0"
                max="40"
                [formControlName]="f"
              />
            </mat-form-field>
          </app-form-field>
        }
        <app-form-field [label]="'students.family.housingType' | transloco" for="family-housing">
          <mat-form-field
            ><input matInput id="family-housing" formControlName="housingType"
          /></mat-form-field>
        </app-form-field>
        <app-form-field [label]="'students.family.incomeLevel' | transloco" for="family-income">
          <mat-form-field
            ><input matInput id="family-income" formControlName="incomeLevel"
          /></mat-form-field>
        </app-form-field>
      </div>
      <div class="checks">
        <mat-checkbox
          [checked]="form().controls.parentsRelated.value === true"
          (change)="form().controls.parentsRelated.setValue($event.checked)"
          >{{ 'students.family.parentsRelated' | transloco }}</mat-checkbox
        >
        <mat-checkbox
          [checked]="form().controls.hasFamilyProblems.value === true"
          (change)="form().controls.hasFamilyProblems.setValue($event.checked)"
          >{{ 'students.family.hasFamilyProblems' | transloco }}</mat-checkbox
        >
      </div>
      @if (form().controls.parentsRelated.value) {
        <app-form-field
          [label]="'students.family.parentsRelationText' | transloco"
          for="family-relationText"
        >
          <mat-form-field
            ><input matInput id="family-relationText" formControlName="parentsRelationText"
          /></mat-form-field>
        </app-form-field>
      }
      <h4 class="sub">{{ 'students.family.address' | transloco }}</h4>
      <app-address-fields [group]="form().controls.address" prefix="family-address" />
    </div>
  `,
  styles: `
    .grid {
      display: grid;
      gap: 12px;
    }
    .checks {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
    .sub {
      margin: 0;
      font-size: 14px;
    }
  `,
})
export class FamilyFields {
  readonly form = input.required<FamilyForm>();
  readonly guardians = input<GuardianItem[]>([]);
  protected readonly counts = ['membersCount', 'sonsCount', 'daughtersCount'] as const;
}
