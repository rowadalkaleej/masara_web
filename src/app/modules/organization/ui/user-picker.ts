import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LoadFailed,
  Loaded,
  typedIn,
  TextLangDirective,
  PersonNamePipe,
  personName,
} from '@shared';
import { UserOption } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';

/**
 * Pick an active user by name or email (server search, debounced). `value` is the user id; `picked` gives the
 * whole option. Typing after a pick clears the value until another user is chosen.
 */
@Component({
  selector: 'app-user-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    ReactiveFormsModule,
    TranslocoPipe,
    LoadFailed,
    MatFormField,
    MatLabel,
    MatInput,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
    TextLangDirective,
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
        @if (found.loading()) {
          <mat-option disabled>{{ 'common.searching' | transloco }}</mat-option>
        } @else if (found.value(); as page) {
          @for (user of page.items; track user.id) {
            <mat-option [value]="user">
              <span class="name"
                ><bdi>{{ user | personName }}</bdi></span
              >
              <span class="muted email" dir="ltr">{{ user.email }}</span>
            </mat-option>
          } @empty {
            <mat-option disabled>{{ 'organization.pickers.noMatch' | transloco }}</mat-option>
          }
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
  private readonly language = inject(LanguageService);

  readonly label = input.required<string>();
  readonly inputId = input('user-picker');
  /** The chosen user's id. */
  readonly value = model<string | null>(null);
  readonly picked = output<UserOption | null>();

  protected readonly text = new FormControl<string | UserOption>('', { nonNullable: true });

  /** Who was found; nothing is asked for less than two letters. */
  protected readonly found = Loaded.search(typedIn(this.text), (term) =>
    term.length >= 2 ? this.api.searchUsers(term) : null,
  );

  constructor() {
    this.text.valueChanges.subscribe((v) => {
      if (typeof v === 'string' && this.value() !== null) {
        this.value.set(null);
        this.picked.emit(null);
      }
    });
  }

  /** Shows an already chosen user, e.g. the current manager. */
  show(user: UserOption | null): void {
    this.text.setValue(user ?? '', { emitEvent: false });
    this.value.set(user?.id ?? null);
  }

  protected display = (v: UserOption | string | null): string =>
    typeof v === 'string' ? v : v ? personName(this.language.code(), v.fullName, v.fullNameEn) : '';

  protected choose(user: UserOption): void {
    this.value.set(user.id);
    this.picked.emit(user);
  }
}
