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
import { ApiError, NotificationService } from '@core';
import { map, startWith } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import {
  DefinitionField,
  DefinitionScreenConfig,
  nameKeys,
} from '../../definitions/definition-config';
import {
  applyDefinitionErrors,
  clearApiErrors,
  fieldControl,
  toApiValue,
  toFormValue,
} from '../../definitions/definition-form-model';
import { DefinitionDetails, DefinitionInput } from '../../definitions/definition.models';
import { DefinitionTypes } from '../../definitions/definition-types';
import { FormField } from '../form-field/form-field';
import { PageHeader } from '../page-header/page-header';
import { DefinitionPicker } from '../fields/definition-picker';

/** Codes: 2–30 of A–Z, 0–9, "_" and "-", upper-cased as typed, fixed after creation (D2). */
export const DEFINITION_CODE_PATTERN = /^[A-Z0-9_-]{2,30}$/;

/**
 * Create or edit a definition of any config-driven type: code, names in both languages, parent, descriptions,
 * then the type's attributes and link sets in the config's order. Editing sends the loaded version
 * (`If-Match`); server field errors land on their fields. A new entry starts with the definitions given by query
 * parameters named after its reference and link fields.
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
  ],
  template: `
    <app-page-header
      [title]="
        ((id() ? 'definitions.form.edit' : 'definitions.form.create') | transloco) +
        ' · ' +
        (config().i18n + '.singular' | transloco)
      "
    />
    @if (config().noteKey; as note) {
      <div class="alert alert-info">{{ note | transloco }}</div>
    }
    <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
      @for (e of formErrors(); track e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco: errorArgs() }}</div>
      }
      <div class="form-grid">
        <app-form-field
          [label]="'definitions.fields.code' | transloco"
          for="code"
          [required]="true"
          [control]="form.controls.code"
          [hint]="(id() ? 'definitions.form.codeFixed' : 'definitions.form.codeHint') | transloco"
        >
          <mat-form-field>
            <input
              matInput
              id="code"
              formControlName="code"
              dir="ltr"
              autocomplete="off"
              (input)="upperCaseCode()"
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
                  [attr.aria-label]="'definitions.form.parentType' | transloco"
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
                    <mat-slide-toggle [id]="'attr-' + field.key" [formControlName]="field.key">{{
                      field.labelKey | transloco
                    }}</mat-slide-toggle>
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
                          [attr.aria-label]="'definitions.fields.unit' | transloco"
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
              <strong>{{ field.labelKey | transloco }}</strong> · {{ field.emptyKey | transloco }}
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
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </div>
    </form>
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
      margin: 12px 0 0;
      font-size: 15px;
    }
  `,
})
export class DefinitionFormPage implements OnInit {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route; absent when creating. */
  readonly id = input<string>();
  /** Query parameter: the parent a new child starts under. */
  readonly parentId = input<string>();

  protected readonly saving = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  /** What the messages of the form's errors name. */
  protected readonly errorArgs = signal<Record<string, unknown>>({});
  protected readonly parentType = signal('');
  private version = 0;
  /** The entry being edited, once it is loaded. */
  private readonly entry = signal<DefinitionDetails | null>(null);

  protected readonly form = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(DEFINITION_CODE_PATTERN)],
    }),
    nameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    nameEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    descriptionAr: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    descriptionEn: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    parentId: new FormControl<string | null>(null),
    attributes: new FormGroup<Record<string, AbstractControl>>({}),
    links: new FormGroup<Record<string, AbstractControl>>({}),
    changeNote: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
  });

  protected readonly attributeFields = computed(() =>
    this.config().fields.filter((f) => f.kind !== 'links'),
  );
  protected readonly linkFields = computed(() =>
    this.config().fields.filter((f) => f.kind === 'links' && !f.onTabs),
  );

  private readonly attributeValues = toSignal(
    this.form.controls.attributes.valueChanges.pipe(
      startWith(null),
      map(() => this.form.controls.attributes.getRawValue() as Record<string, unknown>),
    ),
    { initialValue: {} as Record<string, unknown> },
  );

  protected readonly nameKeys = nameKeys;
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
    const id = this.id();
    if (id) {
      this.form.controls.code.disable();
      this.apis
        .for(config.type)
        .get(id)
        .subscribe((d) => this.show(d));
    } else {
      if (this.parentId()) {
        this.form.controls.parentId.setValue(this.parentId()!);
      }
      this.startWithGiven();
    }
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

  /** A hidden field is not sent, so it must not hold back the save either: a disabled control is not validated. */
  private disableHidden(): void {
    const values = this.form.controls.attributes.getRawValue() as Record<string, unknown>;
    for (const field of this.attributeFields()) {
      const control = this.attribute(field.key);
      const visible = this.shown(field, values);
      if (visible && control.disabled) {
        control.enable({ emitEvent: false });
      } else if (!visible && control.enabled) {
        control.disable({ emitEvent: false });
      }
    }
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
  }

  protected upperCaseCode(): void {
    const control = this.form.controls.code;
    const upper = control.value.toUpperCase();
    if (upper !== control.value) {
      control.setValue(upper, { emitEvent: false });
    }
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
    (id ? api.update(id, input, this.version) : api.create({ ...input, code: v.code })).subscribe({
      next: (saved) => {
        this.notifications.success('definitions.form.saved');
        void this.router.navigate([this.types.get(config.type).route, saved.id]);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.errorArgs.set(error.args ?? {});
        if (error.code === 'validation.failed') {
          this.formErrors.set(applyDefinitionErrors(this.form, error));
        } else if (error.code === 'common.concurrency_conflict' && id) {
          api.get(id).subscribe((d) => this.show(d));
        } else if (error.status !== 403 && error.status < 500 && error.status !== 0) {
          this.formErrors.set(
            applyDefinitionErrors(this.form, {
              ...error,
              errors: [{ field: codeField(error.code), code: error.code }],
            }),
          );
        }
      },
    });
  }

  private show(d: DefinitionDetails): void {
    this.version = d.version;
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

/** The field a non-validation error belongs to, so it shows next to it. */
function codeField(code: string): string {
  if (code.endsWith('.code_taken') || code.endsWith('.code_invalid')) return 'code';
  if (code.endsWith('.name_taken')) return 'nameAr';
  if (code.includes('parent')) return 'parentId';
  return '';
}
