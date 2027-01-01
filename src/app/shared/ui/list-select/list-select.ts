import {
  ChangeDetectionStrategy,
  Component,
  DoCheck,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { MatIconButton } from '@angular/material/button';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadedView } from '../../data/loaded';
import { localName } from '../../pipes/local-name';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { Sentence } from '../sentence/sentence';

/**
 * Chooses one entry of a list that is read from the API; the value is the entry's id. A `mat-select` without options
 * ignores the click that should open it and does not open later, so this one always has an entry: while there is nothing to
 * choose, that entry says why. After a failure the field has a button to try again.
 *
 * `<app-list-select inputId="year" formControlName="yearId" [list]="years" />`
 */
@Component({
  selector: 'app-list-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatFormField,
    MatSuffix,
    MatSelect,
    MatOption,
    MatIcon,
    MatIconButton,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let notice = noticeKey() ? (noticeKey() | transloco) : '';
    <mat-form-field subscriptSizing="dynamic">
      <mat-select
        [id]="inputId()"
        [aria-label]="label()"
        [aria-labelledby]="label() ? '' : inputId() + '-label'"
        [placeholder]="(isWaiting() ? '' : notice) || placeholder() || label()"
        [disabled]="disabled()"
        [errorStateMatcher]="errors"
        [value]="value()"
        [canSelectNullableOptions]="!!allText()"
        (selectionChange)="choose($event.value)"
        (openedChange)="open.set($event)"
        (closed)="touched()"
        (blur)="open() || touched()"
      >
        @if (allText(); as all) {
          <mat-option [value]="null">{{ all }}</mat-option>
        }
        <!-- The notice has no value, and must not be chosen.
             By index, so that the first entry takes over the option of the notice: when the active option of an open list
             goes away, the arrow keys skip the first entry. -->
        @for (item of options(); track $index) {
          <mat-option [value]="item ? idOf()(item) : undefined" [disabled]="!item"
            ><app-sentence [names]="item ? textOf()(item) : notice"
          /></mat-option>
        }
      </mat-select>
      @if (failed()) {
        <button
          matIconButton
          matSuffix
          type="button"
          (click)="retry($event)"
          [attr.aria-label]="'common.retry' | transloco"
          [title]="'common.retry' | transloco"
        >
          <mat-icon svgIcon="refresh" />
        </button>
      }
    </mat-form-field>
    <span class="cdk-visually-hidden" role="status">{{ open() || failed() ? notice : '' }}</span>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ListSelect<T> implements ControlValueAccessor, DoCheck {
  private readonly language = inject(LanguageService);
  private readonly control = inject(NgControl, { self: true, optional: true });

  readonly list = input.required<LoadedView<readonly T[]>>();
  /** The id of the select. Without a `label` it is named by the element with this id and `-label`, as `app-form-field` has. */
  readonly inputId = input('');
  readonly label = input('');
  /** Shown while nothing is chosen; the label when it is not given. */
  readonly placeholder = input('');
  /** For a filter: the entry that stands for no choice, such as "All". It is always there, with the value null. */
  readonly allText = input('');
  /** What to say when the list has no entries. */
  readonly emptyKey = input('common.nothingToChoose');
  readonly idOf = input<(item: T) => string>((item) => (item as { id: string }).id);
  /** What an entry is called. Words beside its name, or a second name, stay apart from it with `named`. */
  readonly textOf = input<(item: T) => string>((item) => {
    const { nameAr, nameEn } = item as { nameAr: string; nameEn: string };
    return localName(this.language.code(), nameAr, nameEn);
  });
  /** The entry that the user chose. */
  readonly chosen = output<T>();

  private readonly select = viewChild(MatSelect);
  protected readonly value = signal<string | null>(null);
  protected readonly disabled = signal(false);
  protected readonly open = signal(false);
  private changed: (value: string | null) => void = () => undefined;
  protected touched: () => void = () => undefined;

  /** Why there is nothing to choose; empty when there are entries. */
  protected readonly noticeKey = computed(() => {
    const list = this.list();
    if (list.value()?.length) return '';
    if (list.loading()) return 'common.loading';
    if (list.failed()) return 'common.loadFailed';
    return list.waiting() ? 'common.chooseEarlierFirst' : this.emptyKey();
  });
  protected readonly isWaiting = computed(() => this.list().waiting());
  protected readonly failed = computed(() => this.list().failed());
  protected readonly options = computed<readonly (T | null)[]>(() =>
    this.noticeKey() ? [null] : this.list().value()!,
  );
  /** The select has no control of its own, so it takes its error from this one's. */
  protected readonly errors = {
    isErrorState: () => !!this.control?.invalid && !!this.control.touched,
  };

  constructor() {
    if (this.control) this.control.valueAccessor = this;
    // The select looks for its value only when the number of options changes, and one entry may replace the notice.
    afterRenderEffect(() => {
      this.options();
      const select = this.select();
      if (!select) return;
      const value = untracked(this.value);
      select.value = null;
      select.value = value;
    });
  }

  ngDoCheck(): void {
    this.select()?.updateErrorState();
  }

  writeValue(value: string | null): void {
    this.value.set(value);
  }

  registerOnChange(changed: (value: string | null) => void): void {
    this.changed = changed;
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected choose(id: string | null): void {
    this.value.set(id);
    this.changed(id);
    const item = this.list()
      .value()
      ?.find((i) => this.idOf()(i) === id);
    if (item) this.chosen.emit(item);
  }

  /** The button goes away while the list loads, so the focus moves to the select first. */
  protected retry(event: Event): void {
    event.stopPropagation();
    this.select()?.focus();
    this.list().reload();
  }
}
