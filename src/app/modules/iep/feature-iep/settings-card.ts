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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  HasUnsavedChanges,
  SectionTitle,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepSettings } from '../data-access/models';
import { IepSections, SECTIONS, SECTION_KEYS } from '../data-access/section-models';
import { IEP_STYLES, leadTo } from '../ui/iep-ui';
import { SettingGroup, ShownAnyway } from '../ui/setting-group';
import { FormInPlace } from './form-in-place';
import {
  SETTING_FIELDS,
  SettingField,
  settingsForm,
  toFormValue,
  toSettings,
} from './settings-form';

/** The settings the IEP took from its template. Each can be changed here, and is then marked as changed by hand. */
@Component({
  selector: 'app-settings-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    SettingGroup,
    MatButton,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
    SectionTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2
          #heading
          class="card-title"
          tabindex="-1"
          [appSectionTitle]="'iep.settingsCard.title' | transloco"
        >
          {{ 'iep.settingsCard.title' | transloco }}
        </h2>
        @if (canEdit() && !edits()) {
          <button matButton="outlined" type="button" (click)="place.open('edit')">
            {{ 'iep.edit' | transloco }}
            <span class="cdk-visually-hidden">{{ 'iep.settingsCard.title' | transloco }}</span>
          </button>
        }
      </div>
      @if (edits()) {
        @if (isDraft()) {
          <p class="muted">{{ 'iep.settingsCard.byHandHint' | transloco }}</p>
        }
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
          @for (g of groups(); track g.key) {
            <h3>{{ 'iep.settingsCard.groups.' + g.heading | transloco }}</h3>
            <div class="form-grid">
              @for (f of g.fields; track f.key) {
                @let name = 'iep.settings.' + f.key | transloco;
                @if (f.key !== 'lengthMonths' || form.controls.length.value === 'Months') {
                  <app-form-field
                    [label]="
                      f.kind === 'number' && f.inDays
                        ? ('iep.settingsCard.inDays' | transloco: { label: name })
                        : name
                    "
                    [for]="f.key"
                    [required]="!!f.required"
                    [hint]="isRule(f) ? ('iep.settingsCard.offHint' | transloco) : undefined"
                    [control]="control(f)"
                  >
                    <mat-form-field>
                      @if (f.kind === 'number') {
                        <input
                          matInput
                          type="number"
                          dir="ltr"
                          [id]="f.key"
                          [attr.aria-required]="f.required"
                          [formControl]="control(f)"
                        />
                      } @else {
                        <mat-select
                          [id]="f.key"
                          [aria-labelledby]="f.key + '-label'"
                          [multiple]="f.kind === 'choices'"
                          [placeholder]="
                            f.kind === 'choices' ? ('iep.guardianSeesNothing' | transloco) : ''
                          "
                          [formControl]="control(f)"
                        >
                          @for (o of optionsOf(f); track o) {
                            <mat-option [value]="o">{{ f.textKey + o | transloco }}</mat-option>
                          }
                        </mat-select>
                      }
                    </mat-form-field>
                  </app-form-field>
                }
              }
            </div>
          }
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
        <div class="groups">
          @for (g of groups(); track g.key) {
            <div>
              <h3>{{ 'iep.settingsCard.groups.' + g.heading | transloco }}</h3>
              <app-setting-group
                [group]="g.key"
                [settings]="settings()"
                [changedByHand]="settings().changedByHand"
                [without]="hidden()"
                [shownAnyway]="shownAnyway()"
              />
              @if (g.key === 'guardian') {
                <p class="muted before">{{ 'iep.settingsCard.guardianHint' | transloco }}</p>
              }
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      .groups {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
        gap: 24px;
      }
      p {
        margin: 0 0 12px;
      }
      .before {
        margin: 8px 0 0;
      }
      form h3 {
        margin-block-start: 24px;
      }
    `,
  ],
})
export class SettingsCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(IepStore);

  readonly settings = input.required<IepSettings>();
  readonly canEdit = input.required<boolean>();
  readonly isDraft = input.required<boolean>();
  /** The optional sections of the IEP. */
  readonly sections = input.required<IepSections>();

  /** The settings hide these, and they are on the IEP all the same. */
  protected readonly shownAnyway = computed(() => {
    const shown: ShownAnyway = {};
    for (const name of SECTIONS) {
      const key = SECTION_KEYS[name];
      const { state, isShown, isAdded } = this.sections()[key].section;
      if (state === 'Hidden' && isShown) shown[key] = isAdded ? 'added' : 'written';
    }
    return shown;
  });
  /**
   * Only the activation uses the first three. They change nothing after it, so they are gone from the page then. They are sent as they
   * were. The consultation is not on paper at all: a copy can reach the guardians, who are never shown it.
   */
  protected readonly hidden = computed(() => [
    ...(this.isDraft() ? [] : ['length', 'lengthMonths', 'guardianSees']),
    ...(this.store.isOnPaper() ? ['consultation'] : []),
  ]);
  protected readonly groups = computed(() =>
    SETTING_FIELDS.map(({ key, fields }) => ({
      key,
      // Without the length, what is left of that group is the notice period and the grace period.
      heading: key === 'dates' && !this.isDraft() ? 'end' : key,
      fields: fields.filter((f) => !this.hidden().includes(f.key)),
    })).filter(({ fields }) => fields.length),
  );
  protected readonly form = settingsForm();
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());
  protected readonly error = signal<string | null>(null);

  constructor() {
    const { length, lengthMonths } = this.form.controls;
    // Months that do not count hold back no save.
    length.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => (value === 'Months' ? lengthMonths.enable() : lengthMonths.disable()));
    effect(() => {
      const settings = this.settings();
      // All settings are sent together. What was typed stays, and the others must be the newest: they would go back else.
      untracked(() => this.fill(settings, false));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.canEdit() && this.form.dirty;
  }

  protected isRule(field: SettingField): boolean {
    return field.kind === 'number' && !field.required;
  }

  /** "Required before activation" can be chosen on a Draft only. */
  protected optionsOf(field: SettingField): readonly unknown[] {
    if (field.kind === 'number') return [];
    const chosen = this.control(field).value;
    return field.options.filter((o) => o !== 'Required' || this.isDraft() || o === chosen);
  }

  protected control({ key }: SettingField): FormControl {
    return this.form.controls[key] as FormControl;
  }

  protected save(): void {
    const { graceDays } = this.form.controls;
    // What the API said of it can be out of date.
    graceDays.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('validation.failed');
      return;
    }
    if (!this.form.dirty) {
      this.close();
      return;
    }
    this.error.set(null);
    const settings = toSettings(this.form.getRawValue());
    this.store.save((iep) => this.api.changeSettings(iep, settings), {
      done: () => this.close(),
      refused: (key, { code }) => {
        if (key && code === 'iep.grace_period.over') {
          graceDays.setErrors({ api: { code: key } });
          leadTo(this.host.nativeElement.querySelector<HTMLElement>('#graceDays'));
        } else {
          this.error.set(key);
        }
      },
    });
  }

  /** Shows the settings as they are saved. */
  protected close(): void {
    this.fill(this.settings(), true);
    this.error.set(null);
    this.place.close();
  }

  private fill(settings: IepSettings, all: boolean): void {
    const value = toFormValue(settings);
    const { length, lengthMonths, masterySessions, masteryConsecutive } = this.form.controls;
    // Two fields of one setting are kept or replaced together.
    const kept = all
      ? new Set<AbstractControl>()
      : new Set(
          [
            [length, lengthMonths],
            [masterySessions, masteryConsecutive],
          ]
            .filter((pair) => pair.some((c) => c.dirty))
            .flat() as AbstractControl[],
        );
    for (const [key, control] of Object.entries(this.form.controls)) {
      if (all || !(control.dirty || kept.has(control))) {
        (control as FormControl).reset(value[key as keyof typeof value]);
      }
    }
  }
}
