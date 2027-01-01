import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { WaitsDirective } from '../../directives/waits.directive';

/** Chooses one file for a control of the form, inside an `app-form-field`. */
@Component({
  selector: 'app-file-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, TextLangDirective, WaitsDirective],
  template: `
    <button matButton="outlined" type="button" [appWaits]="waits()" (click)="fileInput.click()">
      <mat-icon svgIcon="upload_file" /> {{ 'common.files.choose' | transloco }}</button
    ><bdi>{{ fileName() }}</bdi>
    <input
      #fileInput
      class="cdk-visually-hidden"
      type="file"
      tabindex="-1"
      [id]="inputId()"
      [accept]="accept()"
      (change)="pick(fileInput)"
    />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class FilePicker {
  /** The id of the file input, for the label of the field. */
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<File | null>>();
  /** The name to show: of the chosen file, or of the one on file. */
  readonly fileName = input.required<string | undefined>();
  readonly accept = input.required<string>();
  /** While the file is sent. */
  readonly waits = input(false);

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again is noticed.
    input.value = '';
    if (!file) return;
    this.control().setValue(file);
    this.control().markAsTouched();
  }
}
