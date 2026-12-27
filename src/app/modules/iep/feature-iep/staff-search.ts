import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, Loaded } from '@shared';
import { debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepPerson } from '../data-access/models';
import { IepPersonPipe, personName } from '../ui/iep-ui';

/** How many are listed. Whoever is not among them is found by more of their name. */
const LISTED = 20;

/** Searches the staff of the student's branch and chooses one of them. A name that is only typed chooses nobody. */
@Component({
  selector: 'app-staff-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepPersonPipe,
    LoadFailed,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatFormField,
    MatInput,
    MatOption,
  ],
  template: `
    <app-form-field
      [label]="label()"
      [for]="inputId()"
      [required]="true"
      [hint]="hint()"
      [control]="control()"
    >
      <mat-form-field>
        <input
          matInput
          dir="auto"
          autocomplete="off"
          aria-required="true"
          [id]="inputId()"
          [placeholder]="'iep.services.staff.search' | transloco"
          [errorStateMatcher]="errors()"
          [matAutocomplete]="auto"
          [formControl]="text"
          (blur)="auto.isOpen || control().markAsTouched()"
        />
        <mat-autocomplete
          #auto="matAutocomplete"
          [displayWith]="display"
          (closed)="control().markAsTouched()"
        >
          @if (staff.value(); as found) {
            @for (person of found.items; track person.id) {
              <mat-option [value]="person">{{ person | iepPerson }}</mat-option>
            } @empty {
              <mat-option disabled>{{ 'iep.services.staff.none' | transloco }}</mat-option>
            }
            @if (found.totalCount > found.items.length) {
              <mat-option disabled>{{ 'iep.services.staff.more' | transloco }}</mat-option>
            }
          } @else if (staff.loading()) {
            <mat-option disabled>{{ 'common.loading' | transloco }}</mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    </app-form-field>
    @if (staff.failed()) {
      <app-load-failed (retry)="staff.reload()" />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class StaffSearch {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly store = inject(IepStore);

  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  /** The id of who is chosen. */
  readonly control = input.required<FormControl<string | null>>();
  /** Who has it now, by name. */
  readonly current = input<IepPerson | null>(null);

  protected readonly text = new FormControl<string | IepPerson>('', { nonNullable: true });
  private readonly events = toSignal(
    toObservable(this.control).pipe(switchMap((control) => control.events)),
  );
  /** The field has a control of its own for the text, so it takes its error from this one's. A new one is looked at again. */
  protected readonly errors = computed(() => {
    this.events();
    return { isErrorState: () => this.control().invalid && this.control().touched };
  });
  protected readonly display = (who: string | IepPerson | null): string =>
    who && typeof who === 'object' ? personName(who, this.language.code()) : (who ?? '');

  private readonly term = toSignal(
    this.text.valueChanges.pipe(
      map((typed) => (typeof typed === 'string' ? typed.trim() : '')),
      debounceTime(250),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
  private readonly iepId = computed(() => this.store.iep()?.id);
  protected readonly staff = Loaded.following(() => {
    const id = this.iepId();
    return id ? this.api.branchStaff(id, this.term(), LISTED) : null;
  });

  constructor() {
    effect(() => {
      const current = this.current();
      untracked(() => {
        if (!this.control().dirty) this.text.setValue(current ?? '', { emitEvent: false });
      });
    });
    this.text.valueChanges.pipe(takeUntilDestroyed()).subscribe((typed) => {
      this.control().setValue(typeof typed === 'string' ? null : typed.id);
      this.control().markAsDirty();
    });
  }
}
