import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  MatAutocomplete,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
  MatOption,
} from '@angular/material/autocomplete';
import { MatChipGrid, MatChipInput, MatChipRemove, MatChipRow } from '@angular/material/chips';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatIconButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';
import {
  EMPTY,
  Observable,
  catchError,
  combineLatest,
  debounceTime,
  expand,
  last,
  map,
  of,
  switchMap,
} from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import { DefinitionListItem, DefinitionSummary } from '../../definitions/definition.models';
import { LocalNamePipe } from '../../pipes/local-name';

/**
 * Picks one definition (value: id or null) or several (value: id array) of `type`, searching the server's
 * lookup as the user types. Inactive definitions are never offered; one already chosen stays as a muted chip
 * with an "Inactive" badge and can be removed but not added again (FR-DEF-08).
 */
@Component({
  selector: 'app-definition-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatFormField,
    MatSuffix,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOption,
    MatChipGrid,
    MatChipRow,
    MatChipRemove,
    MatChipInput,
    MatIcon,
    MatIconButton,
    MatInput,
    TranslocoPipe,
    LocalNamePipe,
  ],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DefinitionPicker), multi: true },
  ],
  template: `
    <mat-form-field class="picker">
      @if (multiple()) {
        <mat-chip-grid
          #grid
          [disabled]="disabled()"
          [attr.aria-label]="selected().length ? label() : null"
        >
          @for (item of selected(); track item.id) {
            <mat-chip-row
              (removed)="remove(item.id)"
              [class.inactive]="!item.isEffectivelyActive"
              [attr.data-code]="item.code"
            >
              {{ item | localName }}
              @if (!item.isEffectivelyActive) {
                <span class="badge">{{ 'status.inactive' | transloco }}</span>
              }
              <span dir="ltr" class="code">{{ item.code }}</span>
              <button matChipRemove type="button" [attr.aria-label]="'common.remove' | transloco">
                <mat-icon svgIcon="cancel" />
              </button>
            </mat-chip-row>
          }
        </mat-chip-grid>
        <!-- Beside the grid, not in it: a grid has rows only. -->
        <input
          #search
          [id]="inputId()"
          [placeholder]="'definitions.picker.search' | transloco"
          [matChipInputFor]="grid"
          [matAutocomplete]="auto"
          [attr.aria-label]="label()"
          (input)="term.set(search.value)"
          (blur)="touched()"
          autocomplete="off"
        />
      } @else {
        <input
          #search
          matInput
          [id]="inputId()"
          [matAutocomplete]="auto"
          [value]="singleText()"
          [disabled]="disabled()"
          [placeholder]="placeholder() || ('definitions.picker.search' | transloco)"
          [attr.aria-label]="label()"
          (input)="term.set(search.value)"
          (blur)="touched()"
          autocomplete="off"
        />
        @if (selected().length && !disabled()) {
          <button
            matIconButton
            matSuffix
            type="button"
            (click)="clear()"
            [attr.aria-label]="'common.clear' | transloco"
          >
            <mat-icon svgIcon="close" />
          </button>
        }
      }
      <mat-autocomplete
        #auto="matAutocomplete"
        [displayWith]="display"
        (optionSelected)="pick($event)"
      >
        @for (option of options(); track option.id) {
          <mat-option [value]="option" [attr.data-code]="option.code">
            <span dir="ltr" class="code">{{ option.code }}</span> {{ option | localName }}
          </mat-option>
        } @empty {
          <mat-option disabled>{{ 'definitions.picker.none' | transloco }}</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
    @if (!multiple() && selected()[0]; as one) {
      @if (!one.isEffectivelyActive) {
        <span class="badge">{{ 'status.inactive' | transloco }}</span>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .picker {
      inline-size: 100%;
    }
    .code {
      font-family: var(--font-mono, monospace);
      font-size: 12px;
      color: var(--color-text-muted);
      margin-inline-end: 4px;
    }
    .inactive {
      opacity: 0.6;
    }
    .badge {
      font-size: 12px;
      margin-inline-start: 8px;
      padding: 0 6px;
      border-radius: 8px;
      background: var(--color-surface-muted, #eee);
      color: var(--color-text-muted);
    }
  `,
})
export class DefinitionPicker implements ControlValueAccessor {
  private readonly apis = inject(DefinitionApis);
  private readonly language = inject(LanguageService);

  readonly type = input.required<string>();
  readonly multiple = input(false);
  readonly label = input('');
  readonly inputId = input<string>('');
  /** What stands in the field while nothing is chosen: a filter says "All" there. */
  readonly placeholder = input('');
  /** Limit the options to children of this parent (grades of a stage). */
  readonly parentId = input<string | null>(null);
  /** Limit the options to descendants of this definition (skills of a domain). */
  readonly ancestorId = input<string | null>(null);
  /** Ids never offered (the definition itself, its descendants). */
  readonly exclude = input<readonly string[]>([]);
  /** Ids the options are limited to (what a branch offers); null means no limit. */
  readonly allowed = input<readonly string[] | null>(null);
  /** Limit the options to entries with these attributes, among those the type's list is filtered by. */
  readonly attributes = input<Readonly<Record<string, string>> | null>(null);
  /** How many matches are asked for. Raise it when many of them may be excluded. */
  readonly limit = input(30);

  /** What is chosen, with its names. A form reads it to follow the choice. */
  readonly selected = signal<DefinitionSummary[]>([]);
  protected readonly term = signal('');
  protected readonly disabled = signal(false);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');

  private onChange: (value: unknown) => void = () => undefined;
  protected touched: () => void = () => undefined;

  protected readonly singleText = computed(() => {
    const one = this.selected()[0];
    return one ? this.display(one) : '';
  });

  private readonly found = toSignal(
    combineLatest([
      toObservable(this.term),
      toObservable(this.type),
      toObservable(this.parentId),
      toObservable(this.ancestorId),
      toObservable(this.attributes),
    ]).pipe(
      debounceTime(200),
      switchMap(([search, type, parentId, ancestorId, attributes]) =>
        (attributes
          ? this.list(type, search.trim(), attributes)
          : this.apis
              .for(type)
              .lookup({ search: search.trim(), parentId, ancestorId, limit: this.limit() })
        ).pipe(catchError(() => of<DefinitionSummary[]>([]))),
      ),
    ),
    { initialValue: [] },
  );

  protected readonly options = computed(() => {
    const chosen = new Set(this.selected().map((s) => s.id));
    const excluded = new Set(this.exclude());
    const allowed = this.allowed();
    return this.found().filter(
      (o) =>
        !chosen.has(o.id) && !excluded.has(o.id) && (allowed === null || allowed.includes(o.id)),
    );
  });

  /** Only the list filters by attribute. It is read on past the pages that have nothing left to offer. */
  private list(
    type: string,
    search: string,
    attributes: Readonly<Record<string, string>>,
  ): Observable<DefinitionSummary[]> {
    const read = (page: number) =>
      this.apis
        .for(type)
        .list({ ...attributes, search, status: 'active', page, pageSize: this.limit() });
    const excluded = new Set(this.exclude());
    const offered = (items: readonly DefinitionListItem[]) =>
      items.filter((i) => i.isEffectivelyActive && !excluded.has(i.id));
    return read(1).pipe(
      expand((p) =>
        !offered(p.items).length && p.page * p.pageSize < p.totalCount ? read(p.page + 1) : EMPTY,
      ),
      last(),
      map((p) => offered(p.items).map((i) => ({ ...i, type }))),
    );
  }

  writeValue(value: unknown): void {
    const ids = Array.isArray(value) ? (value as string[]) : value ? [value as string] : [];
    if (ids.length === 0) {
      this.selected.set([]);
      return;
    }
    const known = new Map(this.selected().map((s) => [s.id, s]));
    if (ids.every((id) => known.has(id))) {
      this.selected.set(ids.map((id) => known.get(id)!));
      return;
    }
    this.apis
      .for(this.type())
      .lookup({ ids, includeInactive: true, limit: ids.length })
      // Those chosen have to stay without their names too: the next choice emits them all.
      .pipe(catchError(() => of(ids.map((id) => known.get(id) ?? this.unnamed(id)))))
      .subscribe((rows) => {
        const byId = new Map(rows.map((r) => [r.id, r]));
        this.selected.set(ids.map((id) => byId.get(id)).filter((r) => !!r));
      });
  }

  private unnamed(id: string): DefinitionSummary {
    return {
      id,
      type: this.type(),
      code: '',
      nameAr: '…',
      nameEn: '…',
      parentId: null,
      sequence: 0,
      isActive: true,
      isEffectivelyActive: true,
    };
  }

  registerOnChange(fn: (value: unknown) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.touched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected pick(event: MatAutocompleteSelectedEvent): void {
    const option = event.option.value as DefinitionSummary;
    if (this.multiple()) {
      this.selected.update((s) => [...s, option]);
      const el = this.searchInput()?.nativeElement;
      if (el) {
        el.value = '';
      }
    } else {
      this.selected.set([option]);
    }
    this.term.set('');
    this.emit();
  }

  protected remove(id: string): void {
    this.selected.update((s) => s.filter((x) => x.id !== id));
    this.emit();
  }

  protected clear(): void {
    this.selected.set([]);
    this.term.set('');
    this.emit();
  }

  private emit(): void {
    const ids = this.selected().map((s) => s.id);
    this.onChange(this.multiple() ? ids : (ids[0] ?? null));
    this.touched();
  }

  /** The name first: a long code is what a narrow field may cut. */
  protected readonly display = (d: DefinitionSummary | string | null): string =>
    d && typeof d === 'object' ? [this.name(d), d.code].filter(Boolean).join(' · ') : (d ?? '');

  private name(d: DefinitionSummary): string {
    return this.language.code() === 'ar' ? d.nameAr : d.nameEn;
  }
}
