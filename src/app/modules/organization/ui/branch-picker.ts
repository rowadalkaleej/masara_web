import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';
import { LoadFailed, Loaded, localName, typedIn, TextLangDirective } from '@shared';
import { BranchListItem } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';

/**
 * Pick a branch the user can see, by code or name (server search, debounced). `value` is the branch id;
 * labels follow the language. Only active branches are offered unless `includeInactive` is set.
 */
@Component({
  selector: 'app-branch-picker',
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
        [placeholder]="'organization.pickers.branchPlaceholder' | transloco"
      />
      <mat-autocomplete
        #auto="matAutocomplete"
        [displayWith]="display"
        (optionSelected)="choose($event.option.value)"
      >
        @if (found.loading()) {
          <mat-option disabled>{{ 'common.searching' | transloco }}</mat-option>
        } @else if (found.value(); as page) {
          @for (branch of page.items; track branch.id) {
            <mat-option [value]="branch">
              <span dir="ltr" class="code">{{ branch.code }}</span>&ngsp;<bdi>{{
                display(branch)
              }}</bdi>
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
    .code {
      font-weight: 600;
      margin-inline-end: 8px;
    }
  `,
})
export class BranchPicker {
  private readonly api = inject(OrganizationApi);
  private readonly language = inject(LanguageService);

  readonly label = input.required<string>();
  readonly inputId = input('branch-picker');
  readonly includeInactive = input(false);
  /** The chosen branch's id. */
  readonly value = model<string | null>(null);
  readonly picked = output<BranchListItem | null>();

  protected readonly text = new FormControl<string | BranchListItem>('', { nonNullable: true });

  protected readonly found = Loaded.search(typedIn(this.text), (search) =>
    this.api.branches({
      ...{ page: 1, pageSize: 20, search },
      status: this.includeInactive() ? null : 'active',
      sort: 'code',
    }),
  );

  constructor() {
    this.text.valueChanges.subscribe((v) => {
      if (typeof v === 'string' && this.value() !== null) {
        this.value.set(null);
        this.picked.emit(null);
      }
    });
  }

  protected display = (v: BranchListItem | string | null): string =>
    typeof v === 'string' || !v ? (v ?? '') : localName(this.language.code(), v.nameAr, v.nameEn);

  protected choose(branch: BranchListItem): void {
    this.value.set(branch.id);
    this.picked.emit(branch);
  }
}
