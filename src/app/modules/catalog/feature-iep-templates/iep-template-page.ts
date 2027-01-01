import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DefinitionField,
  DefinitionSummary,
  FormField,
  LocalNamePipe,
  Tag,
  inlineApiErrorKey,
  localName,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { Observable, catchError, of, tap } from 'rxjs';
import { CatalogApi, OfferedTemplate } from '../data-access/catalog.api';
import { ENTRY_STYLES, EntryFrame } from '../ui/entry-frame';
import { EntryNames } from '../ui/entry-names';
import { EntryPage } from '../ui/entry-page';
import { MasteryRuleField } from '../ui/objective-defaults';
import { SETTING_GROUPS, settingText } from '../ui/template-settings';

const IN_DAYS: readonly string[] = [
  'noticeDays',
  'graceDays',
  'followUpCheckDays',
  'daysWithoutSession',
];

/**
 * An IEP template: its settings in five groups, and the Age ranges it fits, of which it can be made the default. A new
 * template starts from the settings of the standard one.
 */
@Component({
  selector: 'app-iep-template-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    EntryFrame,
    EntryNames,
    FormField,
    Tag,
    DefinitionPicker,
    MasteryRuleField,
    MatButton,
    MatChipListbox,
    MatChipOption,
    MatFormField,
    MatInput,
    MatRadioButton,
    MatRadioGroup,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-entry-frame [page]="this">
      @if (alwaysActive()) {
        <span summary class="standard">
          <app-tag tone="information">{{ 'catalog.iepTemplates.standard' | transloco }}</app-tag>
          {{ 'catalog.iepTemplates.standardNote' | transloco }}
        </span>
      }
      @if (ready()) {
        <div class="parts">
          @for (g of groups; track g.key) {
            <section class="card" [attr.aria-labelledby]="'group-' + g.key">
              <h2 class="card-title" [id]="'group-' + g.key">
                {{ 'catalog.iepTemplates.groups.' + g.key | transloco }}
              </h2>
              @if (editing()) {
                <div class="editor">
                  @if (g.key === 'about') {
                    <app-entry-names [page]="this" />
                  }
                  @for (key of g.settings; track key) {
                    @if (asksFor(key)) {
                      @let field = fieldOf(key);
                      @let name = 'catalog.iepTemplates.settings.' + key | transloco;
                      <app-form-field
                        [label]="name"
                        [for]="'attr-' + key"
                        [required]="!!field.required"
                        [control]="control(key)"
                        [hint]="hintOf(field)"
                      >
                        @switch (field.kind) {
                          @case ('enum') {
                            <mat-radio-group
                              [formControl]="control(key)"
                              [attr.aria-labelledby]="'attr-' + key + '-label'"
                            >
                              @for (o of field.options ?? []; track o) {
                                <mat-radio-button [value]="o">{{
                                  field.optionsKey + '.' + o | transloco
                                }}</mat-radio-button>
                              }
                            </mat-radio-group>
                          }
                          @case ('number') {
                            <mat-form-field class="number">
                              <input
                                matInput
                                type="number"
                                dir="ltr"
                                [id]="'attr-' + key"
                                [formControl]="control(key)"
                                [min]="field.min ?? null"
                                [max]="field.max ?? null"
                              />
                            </mat-form-field>
                          }
                          @case ('enumSet') {
                            <mat-chip-listbox
                              [multiple]="true"
                              [formControl]="control(key)"
                              [attr.aria-label]="name"
                            >
                              @for (o of field.options ?? []; track o) {
                                <mat-chip-option [value]="o">{{
                                  field.optionsKey + '.' + o | transloco
                                }}</mat-chip-option>
                              }
                            </mat-chip-listbox>
                          }
                          @case ('localizedText') {
                            <div class="form-grid">
                              @for (l of ['ar', 'en']; track l) {
                                <mat-form-field>
                                  <textarea
                                    matInput
                                    [id]="l === 'ar' ? 'attr-' + key : 'attr-' + key + '-en'"
                                    [formControl]="$any(control(key).get(l))"
                                    [rows]="field.rows ?? 2"
                                    [attr.lang]="l"
                                    [attr.dir]="l === 'ar' ? 'rtl' : 'ltr'"
                                    [attr.aria-label]="
                                      name + ' · ' + ('definitions.lang.' + l | transloco)
                                    "
                                    [placeholder]="'definitions.lang.' + l | transloco"
                                  ></textarea>
                                </mat-form-field>
                              }
                            </div>
                          }
                          @case ('links') {
                            <app-definition-picker
                              [inputId]="'attr-' + key"
                              [formControl]="control(key)"
                              [type]="field.targetType!"
                              [multiple]="true"
                              [label]="name"
                            />
                          }
                          @case ('custom') {
                            <app-mastery-rule-field [control]="control(key)" [field]="field" />
                          }
                        }
                      </app-form-field>
                    }
                  }
                </div>
              } @else {
                <dl class="fields">
                  @if (g.key === 'about') {
                    <dt>{{ 'definitions.fields.nameAr' | transloco }}</dt>
                    <dd lang="ar">
                      <bdi>{{ entry()?.nameAr }}</bdi>
                    </dd>
                    <dt>{{ 'definitions.fields.nameEn' | transloco }}</dt>
                    <dd lang="en">
                      <bdi>{{ entry()?.nameEn }}</bdi>
                    </dd>
                  }
                  @for (key of g.settings; track key) {
                    @if (key === 'ageRanges') {
                      <dt>{{ 'catalog.iepTemplates.settings.ageRanges' | transloco }}</dt>
                      <dd>
                        @if (ageRanges().length) {
                          <ul class="ages">
                            @for (r of ageRanges(); track r.id) {
                              <li>
                                <a [routerLink]="['/catalog/age-ranges', r.id]"
                                  ><bdi>{{ r | localName }}</bdi></a
                                >
                                @if (!r.isActive) {
                                  <app-tag>{{ 'status.inactive' | transloco }}</app-tag>
                                }
                                @if (defaultOf()?.includes(r.id)) {
                                  <app-tag tone="information">{{
                                    'catalog.ageRanges.defaultTemplate' | transloco
                                  }}</app-tag>
                                } @else if (canBeDefault()) {
                                  <button
                                    matButton="outlined"
                                    type="button"
                                    [appWaits]="busy()"
                                    (click)="makeDefault(r)"
                                  >
                                    <app-sentence
                                      key="catalog.iepTemplates.makeDefault"
                                      [params]="{ name: (r | localName) }"
                                    />
                                  </button>
                                }
                              </li>
                            }
                          </ul>
                        } @else {
                          {{ 'catalog.ageRanges.allAges' | transloco }}
                        }
                      </dd>
                    } @else if (key !== 'lengthMonths') {
                      <dt>{{ 'catalog.iepTemplates.settings.' + key | transloco }}</dt>
                      <dd>
                        <bdi>{{ textOf(key) }}</bdi>
                      </dd>
                    }
                  }
                </dl>
              }
            </section>
          }
        </div>
      }
    </app-entry-frame>
  `,
  styles: [
    ENTRY_STYLES,
    `
      .standard,
      .ages li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
      }
      .ages {
        display: grid;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .ages button {
        block-size: auto;
        min-block-size: 40px;
        white-space: normal;
      }
      mat-radio-group {
        display: flex;
        flex-wrap: wrap;
        column-gap: 16px;
      }
      .number {
        inline-size: 10rem;
      }
    `,
  ],
})
export class IepTemplatePage extends EntryPage {
  private readonly api = inject(CatalogApi);

  protected readonly groups = SETTING_GROUPS;
  /** Null when they could not be read: then nothing says of which Age ranges the template is the default. */
  private readonly offered = signal<OfferedTemplate[] | null>(null);

  protected readonly ageRanges = computed(() => this.entry()?.links['ageRanges'] ?? []);
  /** The ids of the Age ranges whose new IEPs start on it. */
  protected readonly defaultOf = computed(() => {
    const id = this.entry()?.id;
    return this.offered() && (this.offered()!.find((o) => o.id === id)?.defaultOf ?? []);
  });
  protected readonly canBeDefault = computed(
    () => this.canManage() && !!this.entry()?.isActive && !!this.defaultOf(),
  );

  protected fieldOf(key: string): DefinitionField {
    return this.config().fields.find((f) => f.key === key)!;
  }

  /** The number of months only for a length in months, and no ages for the standard template: it fits every age. */
  protected asksFor(key: string): boolean {
    return key === 'ageRanges' ? !this.alwaysActive() : this.control(key).enabled;
  }

  protected hintOf(field: DefinitionField): string | undefined {
    if (field.hintKey) return this.t(field.hintKey);
    if (field.kind !== 'number') return undefined;
    // The name of a setting says no unit, because the page for reading has it in the value.
    const inDays = IN_DAYS.includes(field.key);
    if (field.required) return inDays ? this.t('catalog.iepTemplates.daysHint') : undefined;
    return this.t(`catalog.iepTemplates.${inDays ? 'daysOffHint' : 'offHint'}`);
  }

  protected textOf(key: string): string {
    return settingText(key, this.entry()?.attributes ?? {}, this.language.code(), this.t);
  }

  protected makeDefault(range: DefinitionSummary): void {
    const here = this.stillHere();
    const done = () => {
      if (!here()) return;
      this.acting.set(false);
      this.refresh();
    };
    this.acting.set(true);
    this.api.setDefaultTemplate(range.id, this.entry()!.id).subscribe({
      next: () => {
        this.notifications.success('catalog.iepTemplates.defaultChanged', {
          name: localName(this.language.code(), range.nameAr, range.nameEn),
        });
        done();
      },
      error: (error: ApiError) => {
        const key = inlineApiErrorKey(error);
        if (key) this.notifications.error(key, error.args);
        done();
      },
    });
  }

  protected override readRest(): Observable<unknown> {
    return this.api.offeredTemplates().pipe(
      catchError(() => of(null)),
      tap((offered) => this.offered.set(offered)),
    );
  }

  /** The note tells when to use the standard template, so a new one does not take it over. */
  protected override newAttributes(): Record<string, unknown> {
    const standard = this.offered()?.find((o) => o.isStandard);
    return { ...standard?.settings, whenToUse: null };
  }

  /** The API refuses any link of the standard template. */
  protected override sentLinks(): Record<string, string[]> {
    return this.alwaysActive() ? {} : super.sentLinks();
  }
}
