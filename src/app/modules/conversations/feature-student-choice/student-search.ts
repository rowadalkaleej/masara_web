import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe, personName } from '@modules/students';
import { FormField, LoadFailed, Loaded } from '@shared';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { StudentFound } from '../data-access/models';

/** How many are listed. Whoever is not among them is found by more of their name. */
const LISTED = 20;

/** Searches the students of the branch and chooses one of them. A name that is only typed chooses nobody. */
@Component({
  selector: 'app-student-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    LoadFailed,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatFormField,
    MatInput,
    MatOption,
    StudentNamePipe,
  ],
  template: `
    <app-form-field
      [label]="'conversations.activityRequest.student' | transloco"
      for="request-student"
      [required]="true"
    >
      <mat-form-field>
        <input
          matInput
          id="request-student"
          dir="auto"
          autocomplete="off"
          aria-required="true"
          [placeholder]="'conversations.activityRequest.search' | transloco"
          [matAutocomplete]="auto"
          [formControl]="text"
          (focus)="isOpened.set(true)"
        />
        <mat-autocomplete #auto="matAutocomplete" [displayWith]="display">
          @if (students.value(); as found) {
            @for (s of found.items; track s.id) {
              <mat-option [value]="s"
                ><bdi>{{ s | studentName }}</bdi> · <bdi dir="ltr">{{ s.studentNumber }}</bdi>
              </mat-option>
            } @empty {
              <mat-option disabled>{{
                'conversations.activityRequest.none' | transloco
              }}</mat-option>
            }
            @if (found.totalCount > found.items.length) {
              <mat-option disabled>{{
                'conversations.activityRequest.more' | transloco
              }}</mat-option>
            }
          } @else if (students.loading()) {
            <mat-option disabled>{{ 'common.loading' | transloco }}</mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    </app-form-field>
    @if (students.failed()) {
      <app-load-failed (retry)="students.reload()" />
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
export class StudentSearch {
  private readonly api = inject(ConversationsApi);
  private readonly language = inject(LanguageService);

  readonly branchId = input.required<string>();
  /** Null when the name was changed after one was chosen. */
  readonly chosen = output<StudentFound | null>();

  protected readonly text = new FormControl<string | StudentFound>('', { nonNullable: true });
  /** Nothing is read before somebody searches. */
  protected readonly isOpened = signal(false);
  protected readonly display = (s: string | StudentFound | null): string =>
    s && typeof s === 'object'
      ? personName(this.language.code(), s.fullNameAr, s.fullNameEn)
      : (s ?? '');

  private readonly typed = toSignal(
    this.text.valueChanges.pipe(
      map((typed) => (typeof typed === 'string' ? typed.trim() : '')),
      debounceTime(250),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
  private readonly search = computed(() =>
    this.isOpened() ? { branchId: this.branchId(), text: this.typed() } : null,
  );
  protected readonly students = Loaded.following(() => {
    const search = this.search();
    return search ? this.api.students(search.branchId, search.text, LISTED) : null;
  });

  constructor() {
    this.text.valueChanges
      .pipe(
        takeUntilDestroyed(),
        map((typed) => (typeof typed === 'string' ? null : typed)),
        distinctUntilChanged(),
      )
      .subscribe((student) => this.chosen.emit(student));
  }
}
