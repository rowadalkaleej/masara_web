import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
import {
  ACCOMMODATION_NOTE_MAX,
  AccommodationValues,
  IepAccommodation,
  OfferedAccommodation,
} from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { ALL_ENTRIES, Iep, IepEntry } from '../data-access/models';
import { fillUntouched } from './controls';

/** The subjects and the note of an accommodation: a new one, one that is suggested, or one that is on the IEP. */
@Component({
  selector: 'app-accommodation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatInput,
    MatRadioButton,
    MatRadioGroup,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let id = accommodation()?.id ?? 'new';
    @let c = form.controls;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <span class="label" [id]="'scope-' + id">{{
        'iep.accommodations.subjects' | transloco
      }}</span>
      <mat-radio-group
        formControlName="forAllSubjects"
        [name]="'scope-' + id"
        [attr.aria-labelledby]="'scope-' + id"
      >
        <mat-radio-button [value]="true">{{
          'iep.accommodations.allSubjects' | transloco
        }}</mat-radio-button>
        <mat-radio-button [value]="false">{{
          'iep.accommodations.someSubjects' | transloco
        }}</mat-radio-button>
      </mat-radio-group>
      @if (!isForAll()) {
        <fieldset>
          <legend class="label">{{ 'iep.accommodations.chooseSubjects' | transloco }}</legend>
          @if (choices(); as subjects) {
            <div class="subjects">
              @for (s of subjects; track s.id) {
                <mat-checkbox [checked]="isTicked(s.id)" (change)="tick(s.id, $event.checked)"
                  ><bdi>{{ s | localName }}</bdi></mat-checkbox
                >
              } @empty {
                <p class="muted">{{ 'iep.accommodations.noSubjects' | transloco }}</p>
              }
            </div>
          } @else if (active.failed()) {
            <app-load-failed (retry)="active.reload()" />
          } @else {
            <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
          }
          @if (needsSubject()) {
            <p class="error" role="alert">{{ 'iep.accommodations.subjectNeeded' | transloco }}</p>
          }
        </fieldset>
      }
      <app-form-field
        [label]="'iep.accommodations.note' | transloco"
        [for]="'note-' + id"
        [hint]="'iep.accommodations.noteHint' | transloco: { max }"
        [control]="c.note"
      >
        <mat-form-field>
          <textarea
            matInput
            rows="2"
            dir="auto"
            [id]="'note-' + id"
            formControlName="note"
          ></textarea>
        </mat-form-field>
      </app-form-field>
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ cancelKey() | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ submitKey() | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .label {
      font-size: 13px;
      font-weight: 500;
    }
    mat-radio-group,
    .subjects {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
    }
    fieldset {
      margin: 8px 0 0;
      padding: 0;
      border: 0;
      min-inline-size: 0;
    }
    legend {
      padding: 0;
    }
    p {
      margin: 4px 0 0;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    app-form-field {
      display: block;
      margin-block-start: 16px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class AccommodationForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly definitions = inject(DefinitionApis);
  protected readonly store = inject(IepStore);

  /** One that is on the IEP. Without it, a new one is made from the `entry`. */
  readonly accommodation = input<IepAccommodation | null>(null);
  readonly entry = input<OfferedAccommodation | null>(null);
  /** A new one is only suggested. */
  readonly suggests = input(false);
  readonly cancelKey = input('common.cancel');
  readonly submitKey = input('common.save');
  /** Left without saving. */
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly max = ACCOMMODATION_NOTE_MAX;
  protected readonly form = new FormGroup({
    forAllSubjects: new FormControl(true, { nonNullable: true }),
    subjectIds: new FormControl<string[]>([], { nonNullable: true }),
    note: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(ACCOMMODATION_NOTE_MAX),
    }),
  });
  protected readonly error = signal<string | null>(null);
  private readonly sent = signal(false);

  protected readonly isForAll = toSignal(this.form.controls.forAllSubjects.valueChanges, {
    initialValue: true,
  });
  private readonly ticked = toSignal(this.form.controls.subjectIds.valueChanges, {
    initialValue: [] as string[],
  });
  /** Read again after a refusal: a subject can have been deactivated since. */
  protected readonly active = Loaded.following<IepEntry[]>(() => {
    this.store.outdated();
    return this.isForAll()
      ? null
      : this.definitions.for('education.subject').lookup({ limit: ALL_ENTRIES });
  });
  /** Those it has already can stay when they are no longer active. */
  protected readonly choices = computed(() => {
    const active = this.active.value();
    if (!active) return null;
    const known = this.accommodation()?.subjects ?? [];
    return [...known.filter((k) => active.every((a) => a.id !== k.id)), ...active];
  });
  /** What is ticked of what can be chosen. */
  private readonly chosen = computed(() => {
    const choices = this.choices();
    const ticked = this.ticked();
    return choices ? choices.map((s) => s.id).filter((id) => ticked.includes(id)) : ticked;
  });
  protected readonly needsSubject = computed(
    () => this.sent() && !this.isForAll() && !this.chosen().length,
  );

  constructor() {
    effect(() => {
      const accommodation = this.accommodation();
      if (accommodation) untracked(() => this.show(accommodation));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected isTicked(id: string): boolean {
    return this.ticked().includes(id);
  }

  protected tick(id: string, checked: boolean): void {
    const { subjectIds } = this.form.controls;
    const others = subjectIds.value.filter((s) => s !== id);
    subjectIds.setValue(checked ? [...others, id] : others);
    subjectIds.markAsDirty();
  }

  protected save(): void {
    this.sent.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.needsSubject()) return;
    const accommodation = this.accommodation();
    if (accommodation && !this.form.dirty) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const { forAllSubjects, note } = this.form.getRawValue();
    const values: AccommodationValues = {
      forAllSubjects,
      subjectIds: forAllSubjects ? [] : this.chosen(),
      note: note.trim() || null,
    };
    this.store.save((iep) => this.send(iep, values), {
      done: () => this.saved.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) =>
        this.suggests()
          ? iep.accommodations.canSuggest
          : iep.canEdit &&
            (!accommodation || iep.accommodations.items.some((a) => a.id === accommodation.id)),
    });
  }

  private send(iep: Iep, values: AccommodationValues): Observable<Iep> {
    const accommodation = this.accommodation();
    if (accommodation) return this.api.changeAccommodation(iep, accommodation.id, values);
    const added = { accommodationId: this.entry()!.id, ...values };
    return this.suggests()
      ? this.api.suggestAccommodation(iep, added)
      : this.api.addAccommodation(iep, added);
  }

  private show({ forAllSubjects, subjects, note }: IepAccommodation): void {
    fillUntouched(
      this.form,
      { forAllSubjects, subjectIds: subjects.map((s) => s.id), note: note ?? '' },
      [['forAllSubjects', 'subjectIds'], ['note']],
    );
  }
}
