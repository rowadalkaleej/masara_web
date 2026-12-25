import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionDetails,
  DefinitionField,
  DefinitionInput,
  DefinitionScreenConfig,
  DefinitionTypes,
  FormField,
  HasUnsavedChanges,
  LoadFailed,
  PageHeader,
  ReviewBadge,
  StatusBadge,
  Tag,
  clearApiErrors,
  codeControl,
  disableHidden,
  fieldControl,
  localName,
  mayDelete,
  nameControl,
  refuseDefinition,
  toApiValue,
  toFormValue,
  translationChanges,
  upperCaseCode,
  usageLabel,
} from '@shared';
import { DefinitionActions, DefinitionHistory, DefinitionPicker } from '@shared/definitions-ui';
import { catchError, combineLatest, forkJoin, map, of, startWith, switchMap, tap } from 'rxjs';
import { CatalogApi, OfferedTemplate } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { ageRangeNames } from '../ui/age-text';
import { MasteryRuleField } from '../ui/objective-defaults';
import { GROUPS, partsOf, valueText } from './template-sentences';

const LIST = '/catalog/iep-templates';

/** The name of an Age range, as the sentence of the ages needs it. */
interface RangeName {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/**
 * An IEP template as sentences. A maintainer taps a value to change it where it stands and saves the whole template
 * once; everyone else reads the same sentences. A new template starts from the settings of the standard one.
 */
@Component({
  selector: 'app-iep-template-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    LoadFailed,
    ReviewBadge,
    StatusBadge,
    Tag,
    DefinitionHistory,
    DefinitionPicker,
    MasteryRuleField,
    MatButton,
    MatIcon,
    MatChipListbox,
    MatChipOption,
    MatFormField,
    MatInput,
    MatProgressBar,
    MatRadioButton,
    MatRadioGroup,
  ],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="load()" />
    } @else if (!ready()) {
      <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
    } @else {
      <app-page-header [title]="title()">
        <div actions>
          @if (entry(); as d) {
            @if (canManage()) {
              @if (!isStandard()) {
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="dirty()"
                  [attr.aria-describedby]="dirty() ? 'save-first' : null"
                  (click)="toggle(d)"
                >
                  {{
                    (d.isActive ? 'definitions.actions.deactivate' : 'definitions.actions.activate')
                      | transloco
                  }}
                </button>
              }
              @if (!d.reviewedAt) {
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="dirty()"
                  [attr.aria-describedby]="dirty() ? 'save-first' : null"
                  (click)="markReviewed(d)"
                >
                  <mat-icon svgIcon="verified" /> {{ 'definitions.actions.review' | transloco }}
                </button>
              }
            }
            @if (canDelete(d) && usageTotal() === 0) {
              <button matButton="outlined" type="button" class="danger" (click)="remove(d)">
                <mat-icon svgIcon="delete" /> {{ 'definitions.actions.delete' | transloco }}
              </button>
            }
          }
        </div>
      </app-page-header>
      @if (canManage() && dirty() && entry(); as d) {
        @if (!isStandard() || !d.reviewedAt) {
          <p class="muted" id="save-first">{{ 'catalog.iepTemplates.saveFirst' | transloco }}</p>
        }
      }
      <div class="alert alert-info">{{ 'catalog.iepTemplates.note' | transloco }}</div>
      @if (!canManage()) {
        <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
      }

      @if (entry(); as d) {
        <div class="card summary">
          <span class="mono" dir="ltr">{{ d.code }}</span>
          <app-status-badge [status]="d.isActive ? 'active' : 'inactive'" />
          @if (!d.reviewedAt) {
            <app-review-badge />
          }
          @if (isStandard()) {
            <app-tag tone="primary">{{ 'catalog.iepTemplates.standard' | transloco }}</app-tag>
            <span>{{ 'catalog.iepTemplates.standardNote' | transloco }}</span>
          }
          @if (defaultOf().length) {
            <span>
              {{ 'catalog.iepTemplates.defaultOf' | transloco }}
              @for (part of defaultOf(); track $index) {
                @if (part.id) {
                  <a [routerLink]="['/catalog/age-ranges', part.id]">{{ part.text }}</a>
                } @else {
                  {{ part.text }}
                }
              }
            </span>
          }
        </div>
        @if (usageFailed()) {
          <div class="card uses">
            <app-load-failed (retry)="usageReload.set(usageReload() + 1)" />
          </div>
        } @else if (usageTotal()) {
          <section class="card uses" aria-labelledby="uses">
            <h2 id="uses">{{ 'definitions.tabs.usage' | transloco }}</h2>
            <ul class="usage">
              @for (u of usage(); track u.kind) {
                <li>
                  <span>{{ usageLabel(u.kind) }}</span> · <strong>{{ u.count }}</strong>
                </li>
              }
            </ul>
            @if (canDelete(d)) {
              <p class="muted">{{ 'definitions.usage.cannotDelete' | transloco }}</p>
            }
          </section>
        }
      }

      <form class="card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @for (e of formErrors(); track e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco: errorArgs() }}</div>
        }
        @if (conflict()) {
          <div class="alert alert-danger" role="alert">
            {{ 'definitions.form.conflict' | transloco }}
            <button type="button" class="reload link-button" (click)="load()">
              {{ 'definitions.form.reload' | transloco }}
            </button>
          </div>
        }
        @if (canManage()) {
          <p class="muted">{{ 'catalog.iepTemplates.tapHint' | transloco }}</p>
        }
        @for (g of groups(); track g.key) {
          <h2>{{ 'catalog.iepTemplates.groups.' + g.key | transloco }}</h2>
          @for (s of g.sentences; track s.key) {
            <p class="sentence">
              @for (part of s.parts; track $index) {
                @if (part.value; as key) {
                  @if (canManage() && !(isStandard() && key === 'ageRanges')) {
                    <button
                      type="button"
                      class="value"
                      [id]="'value-' + key"
                      [class.invalid]="part.invalid"
                      [attr.aria-expanded]="open() === key"
                      [attr.aria-label]="part.label + ': ' + part.text"
                      (click)="open() === key ? close() : edit(key)"
                    >
                      {{ part.text }}
                    </button>
                  } @else {
                    <strong>{{ part.text }}</strong>
                  }
                } @else {
                  <span>{{ part.text }}</span>
                }
              }
            </p>
            @if (open(); as key) {
              @if (s.values.includes(key)) {
                <div class="editor">
                  <ng-container *ngTemplateOutlet="editor; context: { $implicit: key }" />
                  <button matButton="outlined" type="button" (click)="close()">
                    {{ 'catalog.iepTemplates.done' | transloco }}
                  </button>
                </div>
              }
            }
          }
        }
        @if (canManage() && (dirty() || !id())) {
          <div class="form-actions">
            <button matButton type="button" (click)="cancel()">
              {{ 'common.cancel' | transloco }}
            </button>
            <button matButton="filled" type="submit" [disabled]="saving()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        }
      </form>

      @if (entry(); as d) {
        @if (canViewHistory()) {
          <section class="card">
            <button
              matButton
              type="button"
              [attr.aria-expanded]="showHistory()"
              (click)="showHistory.set(!showHistory())"
            >
              {{ 'audit.history' | transloco }}
            </button>
            @if (showHistory()) {
              <app-definition-history [config]="config()" [id]="d.id" [version]="d.version" />
            }
          </section>
        }
      }
    }

    <ng-template #editor let-key>
      @if (key === 'name') {
        <div class="form-grid">
          @if (!id()) {
            <app-form-field
              [label]="'definitions.fields.code' | transloco"
              for="code"
              [required]="true"
              [control]="form.controls.code"
              [hint]="'definitions.form.codeHint' | transloco"
            >
              <mat-form-field>
                <input
                  matInput
                  id="code"
                  [formControl]="form.controls.code"
                  dir="ltr"
                  autocomplete="off"
                  (input)="upperCaseCode(form.controls.code)"
                />
              </mat-form-field>
            </app-form-field>
          }
          <app-form-field
            [label]="'definitions.fields.nameAr' | transloco"
            for="nameAr"
            [required]="true"
            [control]="form.controls.nameAr"
          >
            <mat-form-field>
              <input
                matInput
                id="nameAr"
                [formControl]="form.controls.nameAr"
                dir="rtl"
                lang="ar"
              />
            </mat-form-field>
          </app-form-field>
          <app-form-field
            [label]="'definitions.fields.nameEn' | transloco"
            for="nameEn"
            [required]="true"
            [control]="form.controls.nameEn"
          >
            <mat-form-field>
              <input
                matInput
                id="nameEn"
                [formControl]="form.controls.nameEn"
                dir="ltr"
                lang="en"
              />
            </mat-form-field>
          </app-form-field>
        </div>
      } @else {
        @let field = fieldOf(key);
        <app-form-field
          [label]="field.labelKey | transloco"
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
                [attr.aria-label]="field.labelKey | transloco"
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
                        (field.labelKey | transloco) + ' · ' + ('definitions.lang.' + l | transloco)
                      "
                      [placeholder]="'definitions.lang.' + l | transloco"
                    ></textarea>
                  </mat-form-field>
                }
              </div>
            }
            @case ('links') {
              <app-definition-picker
                #ranges
                [inputId]="'attr-' + key"
                [formControl]="control(key)"
                [type]="field.targetType!"
                [multiple]="true"
                [label]="field.labelKey | transloco"
              />
            }
            @case ('custom') {
              <app-mastery-rule-field [control]="control(key)" [field]="field" />
            }
          }
        </app-form-field>
        @if (key === 'length' && control('lengthMonths').enabled) {
          <ng-container *ngTemplateOutlet="editor; context: { $implicit: 'lengthMonths' }" />
        }
      }
    </ng-template>
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin-block-end: 16px;
    }
    .uses {
      margin-block-end: 16px;
    }
    .uses h2 {
      margin-block-start: 0;
    }
    .usage {
      margin: 0;
    }
    h2 {
      margin: 24px 0 4px;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
    }
    .sentence {
      margin: 0;
      padding-block: 8px;
      overflow-wrap: anywhere;
    }
    .value {
      padding: 4px 8px;
      border: 0;
      border-block-end: 2px solid var(--color-primary);
      border-radius: 4px 4px 0 0;
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font: inherit;
      font-weight: 600;
      text-align: start;
      cursor: pointer;
    }
    .value.invalid {
      border-color: var(--color-danger);
      background: var(--color-danger-soft);
      color: var(--color-danger);
    }
    .editor {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      margin-block: 4px 12px;
      padding-block: 12px;
      border-block: 1px solid var(--color-border);
    }
    .editor > app-form-field,
    .editor > .form-grid {
      inline-size: 100%;
    }
    .number {
      inline-size: 10rem;
    }
    .danger {
      color: var(--color-danger);
    }
  `,
})
export class IepTemplatePage implements OnInit, HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly actions = inject(DefinitionActions);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route; absent for a new template. */
  readonly id = input<string>();

  protected readonly form = new FormGroup({
    code: codeControl(),
    nameAr: nameControl(),
    nameEn: nameControl(),
    attributes: new FormGroup<Record<string, AbstractControl>>({}),
    links: new FormGroup<Record<string, AbstractControl>>({}),
  });
  /** A new value with everything that happens in the form, for what is computed from it. */
  private readonly changed = toSignal(this.form.events.pipe(map(() => ({}))), { initialValue: {} });
  private readonly translations = translationChanges();

  protected readonly entry = signal<DefinitionDetails | null>(null);
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  /** Someone else saved the template since it was read. */
  protected readonly conflict = signal(false);
  protected readonly formErrors = signal<string[]>([]);
  protected readonly errorArgs = signal<Record<string, unknown>>({});
  protected readonly showHistory = signal(false);
  /** The value being changed. */
  protected readonly open = signal<string | null>(null);
  private readonly offered = signal<OfferedTemplate[]>([]);
  private readonly rangeNames = signal<ReadonlyMap<string, RangeName>>(new Map());
  private readonly picker = viewChild<DefinitionPicker>('ranges');
  protected readonly upperCaseCode = upperCaseCode;

  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected readonly canViewHistory = computed(() => this.auth.hasPermission(P.auditView));
  protected readonly isStandard = computed(() => {
    const entry = this.entry();
    return !!entry && !!this.config().alwaysActive?.(entry);
  });
  protected readonly usageReload = signal(0);
  protected readonly usageFailed = signal(false);
  /**
   * What uses the template, for who may act on it: read again with each answer that shows it, because a save can take
   * a use away. Null until it is read, and when it could not be.
   */
  protected readonly usage = toSignal(
    combineLatest([toObservable(this.entry), toObservable(this.usageReload)]).pipe(
      switchMap(([entry]) =>
        entry && (this.canManage() || this.canDelete(entry))
          ? this.definitions
              .for(this.config().type)
              .usage(entry.id)
              .pipe(
                tap(() => this.usageFailed.set(false)),
                catchError(() => {
                  this.usageFailed.set(true);
                  return of(null);
                }),
                startWith(null),
              )
          : of(null),
      ),
    ),
    { initialValue: null },
  );
  protected readonly usageTotal = computed(
    () => this.usage()?.reduce((sum, u) => sum + u.count, 0) ?? null,
  );
  protected readonly dirty = computed(() => {
    this.changed();
    return this.form.dirty;
  });
  protected readonly title = computed(() => {
    this.translations();
    const entry = this.entry();
    return entry
      ? localName(this.language.code(), entry.nameAr, entry.nameEn)
      : this.t('catalog.iepTemplates.new');
  });
  /** The Age ranges whose new IEPs start on this template: their names, and the words between them. */
  protected readonly defaultOf = computed(() => {
    const entry = this.entry();
    const defaults = this.offered().find((o) => o.id === entry?.id)?.defaultOf ?? [];
    const ranges = (entry?.links['ageRanges'] ?? []).filter((r) => defaults.includes(r.id));
    const lang = this.language.code();
    let next = 0;
    return new Intl.ListFormat(lang)
      .formatToParts(ranges.map((r) => localName(lang, r.nameAr, r.nameEn)))
      .map(({ type, value }) => ({
        text: value,
        id: type === 'element' ? ranges[next++].id : null,
      }));
  });

  protected readonly groups = computed(() => {
    this.changed();
    this.translations();
    return GROUPS.map((group) => ({
      ...group,
      sentences: group.sentences.map((sentence) => ({
        ...sentence,
        parts: partsOf(
          this.t(`catalog.iepTemplates.sentences.${sentence.key}`),
          sentence.values,
        ).map((part) =>
          part.value
            ? {
                value: part.value,
                text: this.textOf(part.value),
                label: this.labelOf(part.value),
                invalid: this.controlsOf(part.value).some((c) => c.invalid && c.touched),
              }
            : { text: part.text, value: undefined, label: '', invalid: false },
        ),
      })),
    }));
  });

  constructor() {
    // The picker knows the names of what is chosen; the sentence still needs them once it is closed.
    effect(() => {
      const chosen = this.picker()?.selected() ?? [];
      if (chosen.length) untracked(() => this.remember(chosen));
    });
  }

  ngOnInit(): void {
    for (const field of this.config().fields) {
      const group =
        field.kind === 'links' ? this.form.controls.links : this.form.controls.attributes;
      group.addControl(field.key, fieldControl(field));
    }
    this.disableHidden();
    this.form.controls.attributes.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.disableHidden());
    this.load();
  }

  protected load(): void {
    const id = this.id();
    forkJoin({
      entry: id ? this.definitions.for(this.config().type).get(id) : of(null),
      // Only for the marks and the first values: without it the page still works.
      offered: this.api.offeredTemplates().pipe(catchError(() => of<OfferedTemplate[]>([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ entry, offered }) => {
          this.failed.set(false);
          this.offered.set(offered);
          if (entry) {
            this.form.controls.code.disable();
            this.show(entry);
          } else {
            this.startNew(offered.find((o) => o.isStandard));
          }
          this.ready.set(true);
          if (!entry) this.edit('name');
        },
        error: () => this.failed.set(true),
      });
  }

  protected canDelete(entry: DefinitionDetails): boolean {
    return mayDelete(this.config(), entry, (p) => this.auth.hasPermission(p));
  }

  protected usageLabel(kind: string): string {
    return usageLabel(kind, this.types, this.t);
  }

  protected fieldOf(key: string): DefinitionField {
    return this.config().fields.find((f) => f.key === key)!;
  }

  protected control(key: string): FormControl {
    const { attributes, links } = this.form.controls;
    return (attributes.controls[key] ?? links.controls[key]) as FormControl;
  }

  protected hintOf(field: DefinitionField): string | undefined {
    if (field.hintKey) return this.t(field.hintKey);
    return field.kind === 'number' && !field.required
      ? this.t('catalog.iepTemplates.offHint')
      : undefined;
  }

  /** Opens the editor of a value under its sentence, and moves there. */
  protected edit(key: string): void {
    this.open.set(key);
    this.focus(
      '.editor input:checked, .editor [aria-selected="true"]',
      '.editor :is(input, textarea, button)',
    );
  }

  protected close(): void {
    const key = this.open();
    this.open.set(null);
    this.focus(`#value-${key}`);
  }

  protected cancel(): void {
    const entry = this.entry();
    if (entry) this.show(entry);
    else void this.router.navigate([LIST]);
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.formErrors.set([]);
    if (this.form.invalid) {
      this.openInvalid();
      return;
    }
    if (this.saving()) return;
    const entry = this.entry();
    const api = this.definitions.for(this.config().type);
    const input = this.input(entry);
    this.saving.set(true);
    this.conflict.set(false);
    (entry
      ? api.update(entry.id, input, entry.version)
      : api.create({ ...input, code: this.form.controls.code.value })
    ).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.notifications.success('definitions.form.saved');
        if (entry) {
          this.show(saved);
        } else {
          this.form.markAsPristine();
          void this.router.navigate([LIST, saved.id]);
        }
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.errorArgs.set(error.args ?? {});
        if (error.code === 'common.concurrency_conflict') {
          this.conflict.set(true);
        } else {
          const refuse = () => this.formErrors.set(refuseDefinition(this.form, error));
          refuse();
          this.openInvalid();
          // An editor that opens checks its value again, which takes the API's error away.
          afterNextRender(refuse, { injector: this.injector });
        }
      },
    });
  }

  protected async toggle(entry: DefinitionDetails): Promise<void> {
    if (await this.actions.toggle(this.config().type, entry)) this.load();
  }

  protected async markReviewed(entry: DefinitionDetails): Promise<void> {
    if (await this.actions.review(this.config().type, entry)) this.load();
  }

  /** The API refuses a template that came into use since, and the message says so. */
  protected async remove(entry: DefinitionDetails): Promise<void> {
    if (await this.actions.delete(this.config().type, entry)) {
      this.form.markAsPristine();
      void this.router.navigate([LIST]);
    }
  }

  private input(entry: DefinitionDetails | null): DefinitionInput {
    const { nameAr, nameEn } = this.form.getRawValue();
    const attributes: Record<string, unknown> = {};
    for (const field of this.config().fields) {
      const control = this.control(field.key);
      const value = field.kind === 'links' || control.disabled ? undefined : control.value;
      const sent = value === undefined ? undefined : toApiValue(field, value);
      if (sent !== undefined) attributes[field.key] = sent;
    }
    return {
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim(),
      // The page has no description. One that is there is kept.
      descriptionAr: entry?.descriptionAr ?? null,
      descriptionEn: entry?.descriptionEn ?? null,
      attributes,
      // The standard template fits every age: the API refuses any link of it.
      ...(this.isStandard() ? {} : { links: { ageRanges: this.control('ageRanges').value } }),
    };
  }

  /** Shows the template as it is saved, in place of anything typed. */
  private show(entry: DefinitionDetails): void {
    this.entry.set(entry);
    this.open.set(null);
    this.conflict.set(false);
    this.formErrors.set([]);
    const ranges = entry.links['ageRanges'] ?? [];
    this.remember(ranges);
    this.fill(entry.attributes, entry);
    this.form.controls.links.reset({ ageRanges: ranges.map((r) => r.id) });
  }

  /** The note tells when to use the standard template, so a new one does not take it over. */
  private startNew(standard: OfferedTemplate | undefined): void {
    this.fill({ ...standard?.settings, whenToUse: null }, { code: '', nameAr: '', nameEn: '' });
  }

  private fill(
    settings: Record<string, unknown>,
    { code, nameAr, nameEn }: { code: string; nameAr: string; nameEn: string },
  ): void {
    const attributes = Object.fromEntries(
      this.config()
        .fields.filter((f) => f.kind !== 'links')
        .map((f) => [f.key, toFormValue(f, settings[f.key])]),
    );
    this.form.reset({ code, nameAr, nameEn, attributes, links: { ageRanges: [] } });
  }

  private remember(ranges: readonly RangeName[]): void {
    this.rangeNames.update(
      (names) => new Map([...names, ...ranges.map((r) => [r.id, r] as const)]),
    );
  }

  private disableHidden(): void {
    const values = this.form.controls.attributes.getRawValue() as Record<string, unknown>;
    disableHidden(
      this.config().fields,
      (field) => this.control(field.key),
      (field) => field.visibleWhen?.(values) ?? true,
    );
  }

  private openInvalid(): void {
    const values = GROUPS.flatMap((g) => g.sentences.flatMap((s) => s.values));
    const key = values.find((value) => this.controlsOf(value).some((c) => c.invalid));
    if (key) this.edit(key);
  }

  /** The controls a value of a sentence is made of. */
  private controlsOf(value: string): AbstractControl[] {
    const { code, nameAr, nameEn } = this.form.controls;
    if (value === 'name') return [code, nameAr, nameEn];
    return value === 'length'
      ? [this.control(value), this.control('lengthMonths')]
      : [this.control(value)];
  }

  private textOf(value: string): string {
    const lang = this.language.code();
    const { nameAr, nameEn, attributes, links } = this.form.getRawValue();
    if (value === 'name') {
      return localName(lang, nameAr, nameEn).trim() || this.t('catalog.iepTemplates.noName');
    }
    if (value === 'ageRanges') {
      const names = this.rangeNames();
      const chosen = ((links['ageRanges'] ?? []) as string[]).map((id) => names.get(id));
      return ageRangeNames(
        chosen.filter((r) => !!r),
        lang,
        this.t,
      );
    }
    return valueText(value, attributes, lang, this.t);
  }

  private labelOf(value: string): string {
    return this.t(value === 'name' ? 'definitions.fields.name' : this.fieldOf(value).labelKey);
  }

  /** The first selector that finds something once the page is drawn. */
  private focus(...selectors: string[]): void {
    afterNextRender(
      () => {
        const el = this.host.nativeElement;
        const found = selectors.map((s) => el.querySelector<HTMLElement>(s)).find((e) => !!e);
        found?.focus();
      },
      { injector: this.injector },
    );
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);
}
