import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionSummary,
  FormField,
  HasUnsavedChanges,
  ListSelect,
  Loaded,
  WaitsDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { ALL_ENTRIES, IepPresentLevel } from '../data-access/models';
import { FormInPlace } from './form-in-place';
import { PresentLevelFields, levelTexts, presentLevelForm } from './present-level-fields';

/** Adds the present level of a domain that has none, such as the one that an added objective brought in. */
@Component({
  selector: 'app-add-present-level',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ListSelect,
    PresentLevelFields,
    MatButton,
    WaitsDirective,
  ],
  template: `
    @if (place.opened()) {
      <h3>{{ 'iep.presentLevel.add' | transloco }}</h3>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
        <app-form-field
          class="domain"
          [label]="'iep.ownText.domain' | transloco"
          for="level-domain"
          [required]="true"
          [control]="domainId"
        >
          <app-list-select
            inputId="level-domain"
            emptyKey="iep.presentLevel.allAdded"
            [formControl]="domainId"
            [list]="domains"
          />
        </app-form-field>
        <app-present-level-fields [form]="form" idSuffix="new" />
        <div class="form-actions">
          <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [appWaits]="store.busy()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <button #adder matButton="outlined" type="button" (click)="open()">
        {{ 'iep.presentLevel.add' | transloco }}
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
    }
    .domain {
      display: block;
      max-inline-size: 26rem;
      margin-block-end: 16px;
    }
  `,
})
export class AddPresentLevel implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly definitions = inject(DefinitionApis);
  protected readonly store = inject(IepStore);

  /** Those that the IEP has. */
  readonly levels = input.required<readonly IepPresentLevel[]>();

  private readonly adder = viewChild<unknown, ElementRef<HTMLElement>>('adder', {
    read: ElementRef,
  });
  /** Closed, all that is left is the button. */
  protected readonly place = new FormInPlace<'add'>(() => this.adder()?.nativeElement.focus());
  protected readonly error = signal<string | null>(null);
  protected readonly domainId = new FormControl<string | null>(null, Validators.required);
  protected readonly form = presentLevelForm();
  private readonly taken = computed(() => new Set(this.levels().map((l) => l.domain.id)));
  private readonly all = new Loaded<DefinitionSummary[]>(() =>
    this.definitions.for('catalog.domain').lookup({ limit: ALL_ENTRIES }),
  );
  protected readonly domains = this.all.map((list) => list.filter((d) => !this.taken().has(d.id)));

  hasUnsavedChanges(): boolean {
    return this.domainId.dirty || this.form.dirty;
  }

  protected open(): void {
    this.place.open('add');
    this.all.reload();
  }

  protected close(): void {
    this.domainId.reset();
    this.form.reset();
    this.error.set(null);
    this.place.close();
  }

  protected save(): void {
    this.domainId.markAsTouched();
    this.form.markAllAsTouched();
    if (this.domainId.invalid || this.form.invalid) return;
    const { strengths, needs } = levelTexts(this.form);
    if (!(strengths.ar || strengths.en || needs.ar || needs.en)) {
      this.error.set('iep.presentLevel.writeOne');
      return;
    }
    this.error.set(null);
    const level = { domainId: this.domainId.value!, strengths, needs };
    this.store.save((iep) => this.api.addPresentLevel(iep, level), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
    });
  }
}
