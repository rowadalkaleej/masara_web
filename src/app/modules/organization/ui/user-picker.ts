import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded } from '@shared';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { UserOption } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';

/** How long typing must pause before the server is asked. */
export const PICKER_DEBOUNCE_MS = 250;

/**
 * Pick an active user by name or email (server search, debounced). `value` is the user id; `picked` gives the
 * whole option. Typing after a pick clears the value until another user is chosen.
 */
@Component({
  selector: 'app-user-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LoadFailed,
    MatFormField,
    MatLabel,
    MatInput,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
  ],
  template: `
    <mat-form-field class="picker">
      <mat-label>{{ label() }}</mat-label>
      <input
        #input
        matInput
        [id]="inputId()"
        [formControl]="text"
        [matAutocomplete]="auto"
        autocomplete="off"
        [placeholder]="'organization.pickers.userPlaceholder' | transloco"
      />
      <mat-autocomplete
        #auto="matAutocomplete"
        [displayWith]="display"
        (optionSelected)="choose($event.option.value)"
      >
        @if (found.value(); as page) {
          @for (user of page.items; track user.id) {
            <mat-option [value]="user">
              <span class="name">{{ user.fullName }}</span>
              <span class="muted email" dir="ltr">{{ user.email }}</span>
            </mat-option>
          } @empty {
            <mat-option disabled>{{ 'organization.pickers.noMatch' | transloco }}</mat-option>
          }
        } @else if (found.loading()) {
          <mat-option disabled>{{ 'common.loading' | transloco }}</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
    @if (found.failed()) {
      <app-load-failed (retry)="input.focus(); found.reload()" />
    }
  `,
  styles: `
    .picker {
      width: 100%;
    }
    .name,
    .email {
      display: block;
      line-height: 1.3;
    }
    .email {
      font-size: 12.5px;
      text-align: start;
    }
  `,
})
export class UserPicker {
  private readonly api = inject(OrganizationApi);

  readonly label = input.required<string>();
  readonly inputId = input('user-picker');
  /** The chosen user's id. */
  readonly value = model<string | null>(null);
  readonly picked = output<UserOption | null>();

  protected readonly text = new FormControl<string | UserOption>('', { nonNullable: true });

  private readonly terms = this.text.valueChanges.pipe(
    map((v) => (typeof v === 'string' ? v.trim() : null)),
  );

  private term: string | null = null;
  /** Who was found; nothing is asked for less than two letters. */
  protected readonly found = new Loaded(() =>
    this.term !== null && this.term.length >= 2 ? this.api.searchUsers(this.term) : null,
  );

  constructor() {
    this.found.reload();
    this.terms.subscribe((term) => {
      if (term !== null && this.value() !== null) {
        this.value.set(null);
        this.picked.emit(null);
      }
    });
    this.terms
      .pipe(debounceTime(PICKER_DEBOUNCE_MS), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => {
        this.term = term;
        this.found.value.set(null);
        this.found.reload();
      });
  }

  /** Shows an already chosen user, e.g. the current manager. */
  show(user: UserOption | null): void {
    this.text.setValue(user ?? '', { emitEvent: false });
    this.value.set(user?.id ?? null);
  }

  protected display = (v: UserOption | string | null): string =>
    typeof v === 'string' ? v : (v?.fullName ?? '');

  protected choose(user: UserOption): void {
    this.value.set(user.id);
    this.picked.emit(user);
  }
}
