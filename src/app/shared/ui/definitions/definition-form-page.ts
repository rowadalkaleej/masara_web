import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService, LanguageService } from '@core';
import { map, startWith } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import {
  DefinitionField,
  DefinitionScreenConfig,
  nameKeys,
} from '../../definitions/definition-config';
import {
  clearApiErrors,
  codeControl,
  descriptionControl,
  disableHidden,
  fieldControl,
  nameControl,
  refuseDefinition,
  toApiValue,
  toFormValue,
  upperCaseCode,
} from '../../definitions/definition-form-model';
import { DefinitionDetails, DefinitionInput } from '../../definitions/definition.models';
import { DefinitionTypes } from '../../definitions/definition-types';
import { HasUnsavedChanges } from '../../guards/unsaved-changes.guard';
import { FormField } from '../form-field/form-field';
import { localName } from '../../pipes/local-name';
import { PageHeader, PageAbove } from '../page-header/page-header';
import { DefinitionPicker } from '../fields/definition-picker';
import { listAbove } from '../../definitions/pages-above';
import { EditedRecord } from '../../forms/edited-record';
import { LoadFailed } from '../load-failed/load-failed';
import { Skeleton } from '../skeleton/skeleton';
import { WaitsDirective } from '../../directives/waits.directive';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { Sentence } from '../sentence/sentence';

/**
 * Create or edit a definition of any config-driven type: code, names in both languages, parent, descriptions,
 * then the type's attributes and link sets in the config's order. Editing sends the loaded version
 * (`If-Match`); server field errors land on their fields, and what was typed stays when someone else saved first. A
 * new entry starts with the definitions given by query parameters named after its reference and link fields.
 */
@Component({
  selector: 'app-definition-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NgComponentOutlet,
    TranslocoPipe,
    PageHeader,
    FormField,
    DefinitionPicker,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatSlideToggle,
    MatChipListbox,
    MatChipOption,
    MatButton,
    WaitsDirective,
    LoadFailed,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="
        ((id() ? 'definitions.form.edit' : 'definitions.form.create') | transloco) +
        ' · ' +
        (config().i18n + '.singular' | transloco)
      "
      [above]="above()"
    />
    @if (config().noteKey; as note) {
      <div class="alert alert-info">{{ note | transloco }}</div>
    }
    @switch (record.state()) {
      @case ('loading') {
        <app-skeleton kind="form" />
      }
      @case ('failed') {
        <app-load-failed data-removes (retry)="record.load()" />
      }
      @default {
        <form class="card" data-removes [formGroup]="form" (ngSubmit)="save()" novalidate>
          @for (e of formErrors(); track e) {
            <div class="alert alert-danger" role="alert">
              <app-sentence [key]="e" [params]="errorArgs()" />
            </div>
          }
          @if (conflict()) {
            <div class="alert alert-danger" role="alert">
              {{ 'definitions.form.conflict' | transloco }}
              <button type="button" class="reload link-button" (click)="record.load()">
                {{ 'definitions.form.reload' | transloco }}
              </button>
            </div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'definitions.fields.code' | transloco"
              for="code"
              [required]="true"
              [control]="form.controls.code"
              [hint]="
                (id() ? 'definitions.form.codeFixed' : 'definitions.form.codeHint') | transloco
              "
            >
              <mat-form-field>
                <input
                  matInput
                  id="code"
                  formControlName="code"
                  dir="ltr"
                  autocomplete="off"
                  (input)="upperCaseCode(form.controls.code)"
                />
              </mat-form-field>
            </app-form-field>
            @if (config().parent; as parent) {
              <app-form-field
                [label]="parent.labelKey | transloco"
                for="parentId"
                [required]="parent.required"
                [control]="form.controls.parentId"
              >
                @if (parent.types.length > 1) {
                  <mat-form-field>
                    <mat-select
                      [value]="parentType()"
                      (selectionChange)="changeParentType($event.value)"
                      [aria-label]="'definitions.form.parentType' | transloco"
                    >
                      @for (t of parent.types; track t) {
                        <mat-option [value]="t">{{ typeLabel(t) | transloco }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }
                <app-definition-picker
                  #parentPicker
                  inputId="parentId"
                  formControlName="parentId"
                  [type]="parentType()"
                  [exclude]="id() ? [id()!] : []"
                  [label]="parent.labelKey | transloco"
                />
              </app-form-field>
            } @else {
              <span></span>
            }
            <app-form-field
              [label]="nameKeys(config()).ar | transloco"
              for="nameAr"
              [required]="true"
              [control]="form.controls.nameAr"
            >
              <mat-form-field>
                <input matInput id="nameAr" formControlName="nameAr" dir="rtl" lang="ar" />
              </mat-form-field>
            </app-form-field>
            <app-form-field
              [label]="nameKeys(config()).en | transloco"
              for="nameEn"
              [required]="true"
              [control]="form.controls.nameEn"
            >
              <mat-form-field>
                <input matInput id="nameEn" formControlName="nameEn" dir="ltr" lang="en" />
              </mat-form-field>
            </app-form-field>
            @if (!config().noDescription) {
              <app-form-field
                [label]="'definitions.fields.descriptionAr' | transloco"
                for="descriptionAr"
                [control]="form.controls.descriptionAr"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    id="descriptionAr"
                    formControlName="descriptionAr"
                    rows="2"
                    dir="rtl"
                    lang="ar"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'definitions.fields.descriptionEn' | transloco"
                for="descriptionEn"
                [control]="form.controls.descriptionEn"
              >
                <mat-form-field>
                  <textarea
                    matInput
                    id="descriptionEn"
                    formControlName="descriptionEn"
                    rows="2"
                    dir="ltr"
                    lang="en"
                  ></textarea>
                </mat-form-field>
              </app-form-field>
            }
          </div>

          <div class="form-grid" formGroupName="attributes">
            @for (field of attributeFields(); track field.key) {
              @if (visible(field)) {
                @if (field.sectionKey) {
                  <h3 class="section">{{ field.sectionKey | transloco }}</h3>
                }
                <div [class.wide]="wide(field)">
                  <app-form-field
                    [label]="field.labelKey | transloco"
                    [for]="'attr-' + field.key"
                    [required]="!!field.required"
                    [control]="attribute(field.key)"
                    [hint]="field.hintKey ? (field.hintKey | transloco) : undefined"
                  >
                    @switch (field.kind) {
                      @case ('localizedText') {
                        <div class="pair" [formGroupName]="field.key">
                          <mat-form-field>
                            <textarea
                              matInput
                              [id]="'attr-' + field.key"
                              formControlName="ar"
                              [rows]="field.rows ?? 2"
                              dir="rtl"
                              lang="ar"
                              [attr.aria-label]="
                                (field.labelKey | transloco) +
                                ' · ' +
                                ('definitions.lang.ar' | transloco)
                              "
                              [placeholder]="'definitions.lang.ar' | transloco"
                            ></textarea>
                          </mat-form-field>
                          <mat-form-field>
                            <textarea
                              matInput
                              formControlName="en"
                              [rows]="field.rows ?? 2"
                              dir="ltr"
                              lang="en"
                              [attr.aria-label]="
                                (field.labelKey | transloco) +
                                ' · ' +
                                ('definitions.lang.en' | transloco)
                              "
                              [placeholder]="'definitions.lang.en' | transloco"
                            ></textarea>
                          </mat-form-field>
                        </div>
                      }
                      @case ('text') {
                        <mat-form-field>
                          <input
                            matInput
                            [id]="'attr-' + field.key"
                            [formControlName]="field.key"
                            [attr.dir]="field.ltr ? 'ltr' : null"
                          />
                        </mat-form-field>
                      }
                      @case ('number') {
                        <mat-form-field>
                          <input
                            matInput
                            type="number"
                            [id]="'attr-' + field.key"
                            [formControlName]="field.key"
                            [min]="field.min ?? null"
                            [max]="field.max ?? null"
                            dir="ltr"
                          />
                        </mat-form-field>
                      }
                      @case ('enum') {
                        <mat-form-field>
                          <mat-select
                            [id]="'attr-' + field.key"
                            [aria-labelledby]="'attr-' + field.key + '-label'"
                            [formControlName]="field.key"
                          >
                            @if (!field.required) {
                              <mat-option [value]="null">—</mat-option>
                            }
                            @for (o of field.options ?? []; track o) {
                              <mat-option [value]="o">{{
                                field.optionsKey + '.' + o | transloco
                              }}</mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      }
                      @case ('enumSet') {
                        <mat-chip-listbox
                          [multiple]="true"
                          [formControlName]="field.key"
                          [attr.aria-label]="field.labelKey | transloco"
                        >
                          @for (o of field.options ?? []; track o) {
                            <mat-chip-option [value]="o">{{
                              field.optionsKey + '.' + o | transloco
                            }}</mat-chip-option>
                          }
                        </mat-chip-listbox>
                      }
                      @case ('boolean') {
                        <mat-slide-toggle
                          [id]="'attr-' + field.key"
                          [formControlName]="field.key"
                          >{{ field.labelKey | transloco }}</mat-slide-toggle
                        >
                      }
                      @case ('duration') {
                        <div class="pair" [formGroupName]="field.key">
                          <mat-form-field>
                            <input
                              matInput
                              type="number"
                              [id]="'attr-' + field.key"
                              formControlName="value"
                              [min]="field.min ?? null"
                              [max]="field.max ?? null"
                              dir="ltr"
                            />
                          </mat-form-field>
                          <mat-form-field>
                            <mat-select
                              formControlName="unit"
                              [aria-label]="'definitions.fields.unit' | transloco"
                            >
                              @for (o of field.options ?? []; track o) {
                                <mat-option [value]="o">{{
                                  'definitions.units.' + o | transloco
                                }}</mat-option>
                              }
                            </mat-select>
                          </mat-form-field>
                        </div>
                      }
                      @case ('reference') {
                        <app-definition-picker
                          [inputId]="'attr-' + field.key"
                          [formControlName]="field.key"
                          [type]="field.targetType!"
                          [parentId]="field.ofParent ? (parent()?.id ?? null) : null"
                          [label]="field.labelKey | transloco"
                        />
                      }
                      @case ('custom') {
                        <ng-container
                          *ngComponentOutlet="
                            field.component!;
                            inputs: { control: attribute(field.key), field: field, form: form }
                          "
                        />
                      }
                    }
                  </app-form-field>
                </div>
              } @else if (field.emptyKey && neverHas(field)) {
                <p class="wide">
                  <strong>{{ field.labelKey | transloco }}</strong> ·
                  {{ field.emptyKey | transloco }}
                </p>
              }
            }
          </div>

          @if (linkFields().length) {
            <div class="form-grid" formGroupName="links">
              @for (field of linkFields(); track field.key) {
                @if (visible(field)) {
                  @if (field.sectionKey) {
                    <h3 class="section">{{ field.sectionKey | transloco }}</h3>
                  }
                  <app-form-field
                    [label]="field.labelKey | transloco"
                    [for]="'link-' + field.key"
                    [required]="!!field.required"
                    [control]="link(field.key)"
                    [hint]="field.hintKey ? (field.hintKey | transloco) : undefined"
                  >
                    <app-definition-picker
                      [inputId]="'link-' + field.key"
                      [formControlName]="field.key"
                      [type]="field.targetType!"
                      [multiple]="true"
                      [exclude]="id() ? [id()!] : []"
                      [label]="field.labelKey | transloco"
                    />
                  </app-form-field>
                }
              }
            </div>
          }

          @if (config().revisioned && id()) {
            <app-form-field
              [label]="'definitions.form.changeNote' | transloco"
              for="changeNote"
              [control]="form.controls.changeNote"
              [hint]="'definitions.form.changeNoteHint' | transloco"
            >
              <mat-form-field>
                <input matInput id="changeNote" formControlName="changeNote" />
              </mat-form-field>
            </app-form-field>
          }

          <div class="form-actions">
            <a matButton [routerLink]="cancelLink()">{{ 'common.cancel' | transloco }}</a>
            <button matButton="filled" type="submit" [appWaits]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      }
    }
  `,
  styles: `
    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    @media (max-width: 768px) {
      .pair {
        grid-template-columns: 1fr;
      }
    }
    .wide {
      grid-column: 1 / -1;
    }
    .section {
      grid-column: 1 / -1;
      margin: 8px 0 0;
      font-size: 17px;
      line-height: 24px;
    }
  `,
})
export class DefinitionFormPage implements OnInit, HasUnsavedChanges {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route; absent when creating. */
  readonly id = input<string>();
  /** Query parameter: the parent a new child starts under. */
  readonly parentId = input<string>();

  protected readonly saving = signal(false);
  /** Someone else saved the entry since it was read. */
  protected readonly conflict = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  /** What the messages of the form's errors name. */
  protected readonly errorArgs = signal<Record<string, unknown>>({});
  protected readonly parentType = signal('');
  private version = 0;
  protected readonly record = new EditedRecord(
    () => this.apis.for(this.config().type).get(this.id()!),
    (d) => this.show(d),
  );
  /** The entry being edited, once it is loaded. */
  private readonly entry = signal<DefinitionDetails | null>(null);
  protected readonly above = computed<PageAbove[]>(() => {
    const entry = this.entry();
    const list = listAbove(this.config(), this.types);
    const label =
      entry && (localName(this.language.code(), entry.nameAr, entry.nameEn) || entry.code);
    return label ? [...list, { label, link: [list[1].link, entry.id] }] : list;
  });

  protected readonly form = new FormGroup({
    code: codeControl(),
    nameAr: nameControl(),
    nameEn: nameControl(),
    descriptionAr: descriptionControl(),
    descriptionEn: descriptionControl(),
    parentId: new FormControl<string | null>(null),
    attributes: new FormGroup<Record<string, AbstractControl>>({}),
    links: new FormGroup<Record<string, AbstractControl>>({}),
    changeNote: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
  });

  private readonly fields = computed(() => this.config().fields.filter((f) => f.onForm !== false));
  protected readonly attributeFields = computed(() =>
    this.fields().filter((f) => f.kind !== 'links'),
  );
  protected readonly linkFields = computed(() => this.fields().filter((f) => f.kind === 'links'));

  private readonly attributeValues = toSignal(
    this.form.controls.attributes.valueChanges.pipe(
      startWith(null),
      map(() => this.form.controls.attributes.getRawValue() as Record<string, unknown>),
    ),
    { initialValue: {} as Record<string, unknown> },
  );

  protected readonly nameKeys = nameKeys;
  protected readonly upperCaseCode = upperCaseCode;
  private readonly parentPicker = viewChild<DefinitionPicker>('parentPicker');
  /** The chosen parent, once its names are known. */
  protected readonly parent = computed(() => this.parentPicker()?.selected()[0] ?? null);

  constructor() {
    effect(() => {
      this.parent();
      this.disableHidden();
    });
  }

  protected readonly cancelLink = computed(() => {
    const route = this.types.get(this.config().type).route;
    return this.id() ? [route, this.id()] : [route];
  });

  ngOnInit(): void {
    const config = this.config();
    for (const field of [...this.attributeFields(), ...this.linkFields()]) {
      const group =
        field.kind === 'links' ? this.form.controls.links : this.form.controls.attributes;
      group.addControl(field.key, fieldControl(field));
    }
    this.disableHidden();
    this.form.controls.attributes.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.disableHidden());
    if (config.parent) {
      this.parentType.set(config.parent.types[0]);
      if (config.parent.required) {
        this.form.controls.parentId.addValidators(Validators.required);
      }
    }
    if (this.id()) {
      this.form.controls.code.disable();
      this.record.load();
    } else {
      if (this.parentId()) {
        this.form.controls.parentId.setValue(this.parentId()!);
      }
      this.startWithGiven();
    }
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.record.state() === 'ready' && this.form.dirty;
  }

  private startWithGiven(): void {
    const params = this.route.snapshot.queryParamMap;
    for (const field of [...this.attributeFields(), ...this.linkFields()]) {
      const given = params.get(field.key);
      if (given && field.kind === 'reference') {
        this.attribute(field.key).setValue(given);
      } else if (given && field.kind === 'links') {
        this.link(field.key).setValue([given]);
      }
    }
  }

  protected attribute(key: string): AbstractControl {
    return this.form.controls.attributes.controls[key];
  }

  protected link(key: string): AbstractControl {
    return this.form.controls.links.controls[key];
  }

  protected visible(field: DefinitionField): boolean {
    return this.shown(field, this.attributeValues());
  }

  protected neverHas(field: DefinitionField): boolean {
    const entry = this.entry();
    return !!entry && !!field.hiddenFor?.(entry);
  }

  private shown(field: DefinitionField, attributes: Record<string, unknown>): boolean {
    const parent = this.parent();
    // Until the entry is loaded, it may be one that never has the field.
    const undecided = !!field.hiddenFor && !!this.id() && !this.entry();
    return (
      !undecided &&
      !this.neverHas(field) &&
      (!field.visibleWhen || field.visibleWhen(attributes)) &&
      (!field.visibleUnder || (!!parent && field.visibleUnder(parent)))
    );
  }

  private disableHidden(): void {
    const values = this.form.controls.attributes.getRawValue() as Record<string, unknown>;
    disableHidden(
      this.attributeFields(),
      (field) => this.attribute(field.key),
      (field) => this.shown(field, values),
    );
  }

  protected wide(field: DefinitionField): boolean {
    return (
      field.kind === 'localizedText' ||
      field.kind === 'enumSet' ||
      field.kind === 'custom' ||
      field.kind === 'duration'
    );
  }

  protected typeLabel(type: string): string {
    return this.types.find(type)?.labelKey ?? type;
  }

  protected changeParentType(type: string): void {
    this.parentType.set(type);
    this.form.controls.parentId.setValue(null);
    this.form.controls.parentId.markAsDirty();
  }

  protected save(): void {
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const config = this.config();
    const v = this.form.getRawValue();
    const attributes: Record<string, unknown> = {};
    for (const field of this.attributeFields()) {
      if (!this.visible(field)) {
        continue;
      }
      const value = toApiValue(field, this.attribute(field.key).value);
      if (value !== undefined) {
        attributes[field.key] = value;
      }
    }
    const links: Record<string, string[]> = {};
    for (const field of this.linkFields().filter((f) => this.visible(f))) {
      links[field.key] = (this.link(field.key).value as string[]) ?? [];
    }
    const input: DefinitionInput = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      descriptionAr: v.descriptionAr.trim() || null,
      descriptionEn: v.descriptionEn.trim() || null,
      parentId: config.parent ? v.parentId : null,
      attributes,
      // The API keeps a link set that is not sent.
      ...(this.linkFields().length ? { links } : {}),
      changeNote: v.changeNote.trim() || null,
    };
    const id = this.id();
    const api = this.apis.for(config.type);
    this.saving.set(true);
    this.formErrors.set([]);
    this.conflict.set(false);
    (id ? api.update(id, input, this.version) : api.create({ ...input, code: v.code })).subscribe({
      next: (saved) => {
        this.notifications.success('definitions.form.saved');
        this.form.markAsPristine();
        void this.router.navigate([this.types.get(config.type).route, saved.id]);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.errorArgs.set(error.args ?? {});
        this.conflict.set(error.code === 'common.concurrency_conflict');
        this.formErrors.set(refuseDefinition(this.form, error));
      },
    });
  }

  private show(d: DefinitionDetails): void {
    this.version = d.version;
    this.conflict.set(false);
    this.formErrors.set([]);
    this.entry.set(d);
    const config = this.config();
    if (config.parent && d.ancestors.length) {
      const parent = d.ancestors[d.ancestors.length - 1];
      if (config.parent.types.includes(parent.type)) {
        this.parentType.set(parent.type);
      }
    }
    const attributes: Record<string, unknown> = {};
    for (const field of this.attributeFields()) {
      attributes[field.key] = toFormValue(field, d.attributes?.[field.key]);
    }
    const links: Record<string, unknown> = {};
    for (const field of this.linkFields()) {
      links[field.key] = (d.links?.[field.key] ?? []).map((s) => s.id);
    }
    this.form.reset({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      descriptionAr: d.descriptionAr ?? '',
      descriptionEn: d.descriptionEn ?? '',
      parentId: d.parentId,
      attributes,
      links,
      changeNote: '',
    });
  }
}
