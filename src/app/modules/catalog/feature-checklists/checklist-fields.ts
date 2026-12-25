import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionInput,
  FormField,
  codeControl,
  descriptionControl,
  nameControl,
  upperCaseCode,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { ChecklistDetails, ChecklistMasteryRule } from '../data-access/checklists.api';
import { MasteryRuleField } from '../ui/objective-defaults';

/** Everything of a checklist but its items. Named as the API names it, so that an error finds its field. */
export function checklistForm() {
  return new FormGroup({
    code: codeControl(),
    nameAr: nameControl(),
    nameEn: nameControl(),
    descriptionAr: descriptionControl(),
    descriptionEn: descriptionControl(),
    attributes: new FormGroup({
      discipline: new FormControl<string | null>(null, Validators.required),
      masteryRule: new FormControl<ChecklistMasteryRule | null>(null, Validators.required),
    }),
    links: new FormGroup({
      ageRanges: new FormControl<string[]>([], { nonNullable: true }),
    }),
  });
}

export type ChecklistForm = ReturnType<typeof checklistForm>;

/** Starts the form from a checklist as it was read, with nothing changed. */
export function showChecklist(form: ChecklistForm, d: ChecklistDetails): void {
  form.reset({
    code: d.code,
    nameAr: d.nameAr,
    nameEn: d.nameEn,
    descriptionAr: d.descriptionAr ?? '',
    descriptionEn: d.descriptionEn ?? '',
    attributes: d.attributes as { discipline: string; masteryRule: ChecklistMasteryRule },
    links: { ageRanges: (d.links['ageRanges'] ?? []).map((range) => range.id) },
  });
  form.controls.code.disable();
  if (d.currentVersionIsUsed) form.controls.attributes.controls.discipline.disable();
}

/** The fields as they are sent. Only a new checklist has a code to send. */
export function checklistInput(form: ChecklistForm, isNew: boolean): DefinitionInput {
  const v = form.getRawValue();
  return {
    ...(isNew ? { code: v.code } : {}),
    nameAr: v.nameAr.trim(),
    nameEn: v.nameEn.trim(),
    descriptionAr: v.descriptionAr.trim() || null,
    descriptionEn: v.descriptionEn.trim() || null,
    attributes: v.attributes,
    links: v.links,
  };
}

/** The fields of a checklist beside its items, the same whether the items are typed or loaded from a file. */
@Component({
  selector: 'app-checklist-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    DefinitionPicker,
    MasteryRuleField,
    MatFormField,
    MatInput,
  ],
  template: `
    <div class="form-grid" [formGroup]="form()">
      <app-form-field
        [label]="'definitions.fields.code' | transloco"
        for="code"
        [required]="true"
        [control]="form().controls.code"
        [hint]="
          (checklist() ? 'definitions.form.codeFixed' : 'definitions.form.codeHint') | transloco
        "
      >
        <mat-form-field>
          <input
            matInput
            id="code"
            formControlName="code"
            dir="ltr"
            autocomplete="off"
            (input)="upperCaseCode(form().controls.code)"
          />
        </mat-form-field>
      </app-form-field>
      <span></span>
      <app-form-field
        [label]="'definitions.fields.nameAr' | transloco"
        for="nameAr"
        [required]="true"
        [control]="form().controls.nameAr"
      >
        <mat-form-field>
          <input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar" />
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'definitions.fields.nameEn' | transloco"
        for="nameEn"
        [required]="true"
        [control]="form().controls.nameEn"
      >
        <mat-form-field>
          <input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en" />
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'definitions.fields.descriptionAr' | transloco"
        for="descriptionAr"
        [control]="form().controls.descriptionAr"
      >
        <mat-form-field>
          <textarea
            matInput
            id="descriptionAr"
            formControlName="descriptionAr"
            rows="2"
            dir="rtl"
            lang="ar"
          ></textarea>
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'definitions.fields.descriptionEn' | transloco"
        for="descriptionEn"
        [control]="form().controls.descriptionEn"
      >
        <mat-form-field>
          <textarea
            matInput
            id="descriptionEn"
            formControlName="descriptionEn"
            rows="2"
            dir="ltr"
            lang="en"
          ></textarea>
        </mat-form-field>
      </app-form-field>
      <ng-container formGroupName="attributes">
        <app-form-field
          [label]="'catalog.fields.discipline' | transloco"
          for="attr-discipline"
          [required]="true"
          [control]="attributes().discipline"
          [hint]="
            (checklist()?.currentVersionIsUsed
              ? 'catalog.checklists.disciplineFixed'
              : 'catalog.checklists.disciplineHint'
            ) | transloco
          "
        >
          <app-definition-picker
            inputId="attr-discipline"
            formControlName="discipline"
            type="catalog.discipline"
            [label]="'catalog.fields.discipline' | transloco"
          />
        </app-form-field>
        <app-form-field
          [label]="'catalog.fields.masteryRule' | transloco"
          for="attr-masteryRule"
          [required]="true"
          [control]="attributes().masteryRule"
          [hint]="'catalog.checklists.masteryRuleHint' | transloco"
        >
          <app-mastery-rule-field [control]="attributes().masteryRule" [percentRequired]="true" />
        </app-form-field>
      </ng-container>
      <ng-container formGroupName="links">
        <app-form-field
          [label]="'catalog.fields.ageRanges' | transloco"
          for="link-ageRanges"
          [control]="form().controls.links.controls.ageRanges"
          [hint]="'catalog.ageRanges.linkHint' | transloco"
        >
          <app-definition-picker
            inputId="link-ageRanges"
            formControlName="ageRanges"
            type="catalog.age_range"
            [multiple]="true"
            [label]="'catalog.fields.ageRanges' | transloco"
          />
        </app-form-field>
      </ng-container>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ChecklistFields {
  readonly form = input.required<ChecklistForm>();
  /** As it was read; null for a new one. */
  readonly checklist = input<ChecklistDetails | null>(null);

  protected readonly attributes = computed(() => this.form().controls.attributes.controls);
  protected readonly upperCaseCode = upperCaseCode;
}
