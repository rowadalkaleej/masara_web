import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, Tag } from '@shared';

/** A note, and whether it is internal: the guardian never sees an internal note. */
@Component({
  selector: 'app-note-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoPipe, FormField, MatFormField, MatInput, MatCheckbox],
  template: `
    <app-form-field
      [label]="'diagnosis.sections.note.label' | transloco"
      [for]="fieldId()"
      [control]="note()"
      [required]="required()"
    >
      <mat-form-field>
        <textarea
          matInput
          rows="2"
          dir="auto"
          [id]="fieldId()"
          [formControl]="note()"
          [attr.aria-required]="required() || null"
          [attr.aria-label]="
            about() ? ('diagnosis.sections.note.label' | transloco) + ': ' + about() : null
          "
        ></textarea>
      </mat-form-field>
    </app-form-field>
    <mat-checkbox [formControl]="isInternal()">
      {{ 'diagnosis.sections.note.internal' | transloco }}
      <span class="muted">{{ 'diagnosis.sections.note.internalHint' | transloco }}</span>
    </mat-checkbox>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      inline-size: 100%;
    }
    .muted {
      font-size: 12px;
    }
  `,
})
export class NoteFields {
  readonly fieldId = input.required<string>();
  readonly note = input.required<FormControl<string>>();
  readonly isInternal = input.required<FormControl<boolean>>();
  readonly required = input(false);
  /** What the note is about, when the page has several. */
  readonly about = input<string>();
}

/** A note as its readers see it. */
@Component({
  selector: 'app-note-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, Tag],
  template: `
    <p dir="auto">{{ note() }}</p>
    @if (isInternal()) {
      <app-tag>{{ 'diagnosis.sections.note.internalTag' | transloco }}</app-tag>
    }
  `,
  styles: `
    p {
      margin: 0 0 4px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class NoteText {
  readonly note = input.required<string>();
  readonly isInternal = input.required<boolean>();
}
