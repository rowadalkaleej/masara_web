import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, upperCaseCode } from '@shared';
import { EntryPage } from './entry-page';

/** The fields of the names of an entry on its own page, and of the code of a new one. */
@Component({
  selector: 'app-entry-names',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput],
  template: `
    @let c = page().form.controls;
    <div class="form-grid">
      @if (!page().id()) {
        <app-form-field
          [label]="'definitions.fields.code' | transloco"
          for="code"
          [required]="true"
          [control]="c.code"
          [hint]="'definitions.form.codeHint' | transloco"
        >
          <mat-form-field>
            <input
              matInput
              id="code"
              [formControl]="c.code"
              dir="ltr"
              autocomplete="off"
              (input)="upperCaseCode(c.code)"
            />
          </mat-form-field>
        </app-form-field>
      }
      <app-form-field
        [label]="'definitions.fields.nameAr' | transloco"
        for="nameAr"
        [required]="true"
        [control]="c.nameAr"
      >
        <mat-form-field>
          <input matInput id="nameAr" [formControl]="c.nameAr" dir="rtl" lang="ar" />
        </mat-form-field>
      </app-form-field>
      <app-form-field
        [label]="'definitions.fields.nameEn' | transloco"
        for="nameEn"
        [required]="true"
        [control]="c.nameEn"
      >
        <mat-form-field>
          <input matInput id="nameEn" [formControl]="c.nameEn" dir="ltr" lang="en" />
        </mat-form-field>
      </app-form-field>
    </div>
  `,
})
export class EntryNames {
  readonly page = input.required<EntryPage>();
  protected readonly upperCaseCode = upperCaseCode;
}
