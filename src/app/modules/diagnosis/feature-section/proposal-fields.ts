import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LocalNamePipe } from '@shared';
import { PRIORITY_MAX, SectionItem } from '../data-access/section-models';
import { NoteFields } from '../ui/note-fields';
import { ProposalForm } from './proposals-form';

/** The priority and the note of a decision, proposed or confirmed. */
@Component({
  selector: 'app-proposal-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LocalNamePipe,
    FormField,
    NoteFields,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @let i = item();
    @let c = form().controls;
    <app-form-field
      class="priority"
      [label]="'diagnosis.sections.proposals.priority' | transloco"
      [for]="'priority-' + i.id"
      [required]="required()"
      [control]="c.priority"
    >
      <mat-form-field>
        <input
          matInput
          type="number"
          dir="ltr"
          min="1"
          [max]="max"
          [id]="'priority-' + i.id"
          [formControl]="c.priority"
          [attr.aria-required]="required() || null"
          [attr.aria-describedby]="'review-' + i.id"
        />
      </mat-form-field>
    </app-form-field>
    @if (noteOpen() || c.note.value) {
      <app-note-fields
        [fieldId]="'proposal-note-' + i.id"
        [about]="i | localName"
        [note]="c.note"
        [isInternal]="c.isNoteInternal"
      />
    } @else {
      <button matButton type="button" (click)="noteOpen.set(true)">
        {{ 'diagnosis.sections.note.add' | transloco }}
        <span class="cdk-visually-hidden">{{ i | localName }}</span>
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px 16px;
      margin-block-start: 8px;
    }
    .priority {
      flex: 0 1 8rem;
    }
    .priority mat-form-field {
      inline-size: 100%;
    }
    app-note-fields {
      flex: 1 1 100%;
    }
  `,
})
export class ProposalFields {
  readonly item = input.required<Pick<SectionItem, 'id' | 'nameAr' | 'nameEn'>>();
  readonly form = input.required<ProposalForm>();
  /** Whether the priority is required: it is for a weak point. */
  readonly required = input(false);

  protected readonly max = PRIORITY_MAX;
  /** The user asked for the note's field. One with a note is open anyway. */
  protected readonly noteOpen = signal(false);
}
