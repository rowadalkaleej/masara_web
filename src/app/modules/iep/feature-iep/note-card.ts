import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  HasUnsavedChanges,
  SectionTitle,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepApi, NoteKind } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { NOTE_MAX } from '../data-access/models';
import { IEP_STYLES } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';
import { FormInPlace } from './form-in-place';

/** A short note on the IEP, written in one language: the family's priorities, the student's own views, or a medical text. */
@Component({
  selector: 'app-note-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepNonePipe,
    MatButton,
    MatFormField,
    MatInput,
    SectionTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let title = 'iep.notes.' + kind() + '.title' | transloco;
    <section class="card">
      <div class="title">
        <h2 #heading class="card-title" tabindex="-1" [appSectionTitle]="title">{{ title }}</h2>
        @if (canEdit() && !edits()) {
          <button matButton="outlined" type="button" (click)="place.open('edit')">
            {{ 'iep.edit' | transloco }} <span class="cdk-visually-hidden">{{ title }}</span>
          </button>
        }
      </div>
      @if (aboutKey(); as about) {
        <p class="muted about">{{ about | transloco }}</p>
      }
      @if (edits()) {
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
          <app-form-field
            [label]="title"
            [for]="kind()"
            [hint]="'iep.notes.hint' | transloco: { max }"
            [control]="control"
          >
            <mat-form-field>
              <textarea
                matInput
                [id]="kind()"
                rows="4"
                dir="auto"
                [formControl]="control"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <div class="form-actions">
            <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [appWaits]="store.busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else if (text()) {
        <p class="text">
          <bdi>{{ text() }}</bdi>
        </p>
      } @else {
        <p class="muted">{{ 'iep.notes.' + kind() + '.empty' | iepNone | transloco }}</p>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      .about {
        margin-block-end: 12px;
      }
      mat-form-field {
        inline-size: 100%;
      }
    `,
  ],
})
export class NoteCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly kind = input.required<NoteKind>();
  readonly text = input.required<string | null>();
  readonly canEdit = input.required<boolean>();
  /** Says what it is for and who reads it. */
  readonly aboutKey = input('');

  protected readonly max = NOTE_MAX;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());
  protected readonly error = signal<string | null>(null);
  protected readonly control = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(NOTE_MAX),
  });

  constructor() {
    effect(() => {
      const text = this.text();
      // What was typed and not saved stays.
      untracked(() => {
        if (!this.control.dirty) this.control.reset(text ?? '');
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.canEdit() && this.control.dirty && this.typed() !== this.text();
  }

  protected save(): void {
    this.control.markAsTouched();
    if (this.control.invalid) return;
    if (!this.hasUnsavedChanges()) {
      this.close();
      return;
    }
    this.error.set(null);
    this.store.save((iep) => this.api.changeNote(iep, this.kind(), this.typed()), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
    });
  }

  /** Shows the note as it is saved. */
  protected close(): void {
    this.control.reset(this.text() ?? '');
    this.error.set(null);
    this.place.close();
  }

  /** Null for none, as the API answers it. */
  private typed(): string | null {
    return this.control.value.trim() || null;
  }
}
