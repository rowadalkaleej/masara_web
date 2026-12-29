import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';

export interface PublishDialogData {
  /** The version that this makes. */
  number: number;
  runningIeps: number;
}

/**
 * Asks who gets the new version of a session form. Nothing is chosen at first: whoever publishes has to say it each
 * time. Closes with whether it reaches the running IEPs.
 */
@Component({
  selector: 'app-publish-dialog',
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
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ 'catalog.sessionForms.publish.title' | transloco: { n: data.number } }}
    </h2>
    <form (submit)="submit($event)" novalidate>
      <mat-dialog-content>
        <p>
          {{
            'catalog.sessionForms.publish.' + (data.runningIeps ? 'running' : 'noneRunning')
              | transloco: { n: data.runningIeps }
          }}
        </p>
        <app-form-field
          [label]="'catalog.sessionForms.publish.choice' | transloco"
          for="publish-choice"
          [required]="true"
          [control]="choice"
        >
          <mat-radio-group
            id="publish-choice"
            aria-labelledby="publish-choice-label"
            [formControl]="choice"
          >
            @for (option of options; track option.key) {
              <mat-radio-button [value]="option.value">
                <strong>{{
                  'catalog.sessionForms.publish.' + option.key + '.label' | transloco
                }}</strong>
                <span class="muted">{{
                  'catalog.sessionForms.publish.' + option.key + '.follows' | transloco
                }}</span>
              </mat-radio-button>
            }
          </mat-radio-group>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button matButton="filled" type="submit" [disabled]="choice.invalid">
          {{ 'catalog.sessionForms.publish.action' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 16px;
    }
    mat-radio-group {
      display: grid;
      gap: 12px;
    }
    strong,
    span {
      display: block;
    }
  `,
})
export class PublishDialog {
  private readonly ref = inject<MatDialogRef<PublishDialog, boolean>>(MatDialogRef);
  protected readonly data = inject<PublishDialogData>(MAT_DIALOG_DATA);
  protected readonly choice = new FormControl<boolean | null>(null, Validators.required);
  protected readonly options = [
    { key: 'newOnly', value: false },
    { key: 'alsoRunning', value: true },
  ];

  protected submit(event: Event): void {
    event.preventDefault();
    const { value } = this.choice;
    if (value !== null) this.ref.close(value);
  }
}
