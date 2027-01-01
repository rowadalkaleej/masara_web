import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiError, AuthService, LanguageService, NotificationService, openNotFound } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionDetails,
  DefinitionField,
  DefinitionInput,
  DefinitionScreenConfig,
  DefinitionTypes,
  HasUnsavedChanges,
  Translate,
  clearApiErrors,
  codeControl,
  disableHidden,
  fieldControl,
  inlineApiErrorKey,
  localName,
  mayDelete,
  nameControl,
  refuseDefinition,
  toApiValue,
  toFormValue,
  translationChanges,
} from '@shared';
import { DefinitionActions } from '@shared/definitions-ui';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  forkJoin,
  map,
  of,
  skip,
  startWith,
  switchMap,
  tap,
} from 'rxjs';

/**
 * The page of one entry, for the kinds whose own page is their form too. It opens for reading. Who may manage the kind
 * chooses to edit it there, then saves or cancels. A new entry, and the address of the form, open for editing.
 * `EntryFrame` draws what these pages share.
 */
@Directive()
export abstract class EntryPage implements OnInit, HasUnsavedChanges {
  private readonly definitions = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly actions = inject(DefinitionActions);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly language = inject(LanguageService);
  protected readonly notifications = inject(NotificationService);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route; absent for a new entry. */
  readonly id = input<string>();

  readonly form = new FormGroup({
    code: codeControl(),
    nameAr: nameControl(),
    nameEn: nameControl(),
    attributes: new FormGroup<Record<string, AbstractControl>>({}),
    links: new FormGroup<Record<string, AbstractControl>>({}),
  });

  /** The entry as it is saved. Null for a new one. */
  readonly entry = signal<DefinitionDetails | null>(null);
  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly editing = signal(false);
  readonly saving = signal(false);
  /** Someone else saved the entry since it was read. */
  readonly conflict = signal(false);
  readonly formErrors = signal<string[]>([]);
  readonly errorArgs = signal<Record<string, unknown>>({});
  /** The entry is being read. */
  private readonly loading = signal(false);
  protected readonly acting = signal(false);
  /** Editing waits until an action is done and the entry is read again: that would take away what was typed. */
  readonly busy = computed(() => this.loading() || this.acting());

  readonly canManage = computed(() => this.auth.hasPermission(this.config().permissions.manage));
  readonly canDelete = computed(() => {
    const entry = this.entry();
    return !!entry && mayDelete(this.config(), entry, (p) => this.auth.hasPermission(p));
  });
  readonly alwaysActive = computed(() => {
    const entry = this.entry();
    return !!entry && !!this.config().alwaysActive?.(entry);
  });
  /** Of the kind's list. */
  readonly route = computed(() => this.types.get(this.config().type).route);
  readonly title = computed(() => {
    this.translations();
    const entry = this.entry();
    return entry
      ? localName(this.language.code(), entry.nameAr, entry.nameEn)
      : this.t(`${this.config().i18n}.new`);
  });

  /** Grows each time that something of the entry may have changed. */
  readonly changes = signal(0);
  readonly usageFailed = signal(false);
  private readonly usageOf = computed(() => ({ entry: this.entry(), changes: this.changes() }));
  /** What uses the entry, for who may act on it. Null until it is read, and when it could not be. */
  readonly usage = toSignal(
    toObservable(this.usageOf).pipe(
      switchMap(({ entry }) =>
        entry && (this.canManage() || this.canDelete())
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
  readonly usageTotal = computed(() => this.usage()?.reduce((sum, u) => sum + u.count, 0) ?? null);

  /** Another one for each entry that is opened in this page. */
  private visit = 0;
  private readonly reads = new Subject<void>();
  /** The address of the form was opened. It is left for the entry's own one once the editing is over. */
  private readonly atForm = !!this.activated.snapshot.routeConfig?.path?.endsWith('/edit');

  /** Reads and keeps what the page shows besides the entry. It never fails: the page still works without. */
  protected abstract readRest(id: string | undefined): Observable<unknown>;

  /** The attributes a new entry starts with. */
  protected newAttributes(): Record<string, unknown> {
    return {};
  }

  /** What holds back a save besides the fields themselves. */
  protected refuses(): boolean {
    return false;
  }

  /** The link sets a save sends. The API keeps one that is left out. */
  protected sentLinks(): Record<string, string[]> {
    return this.form.controls.links.getRawValue();
  }

  constructor() {
    this.reads
      .pipe(
        switchMap(() => {
          const whole = this.loading();
          const id = this.id();
          return forkJoin({
            entry: whole && id ? this.definitions.for(this.config().type).get(id) : of(null),
            rest: this.readRest(id),
          }).pipe(
            map(({ entry }) => ({ whole, entry, failed: false })),
            catchError((error: ApiError) => {
              if (error.status !== 404) return of({ whole, entry: null, failed: true });
              // What was typed is of an entry that is gone: nobody is asked about it.
              this.form.markAsPristine();
              openNotFound(this.router);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ whole, entry, failed }) => {
        if (!whole) return;
        this.loading.set(false);
        this.failed.set(failed);
        if (failed) return;
        if (entry) this.show(entry);
        else this.fill(this.newAttributes(), {}, { code: '', nameAr: '', nameEn: '' });
        this.ready.set(true);
      });
    // The router keeps the page when only the id in the address changes.
    toObservable(this.id)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.visit++;
        this.ready.set(false);
        this.saving.set(false);
        this.acting.set(false);
        this.form.markAsPristine();
        this.editing.set(this.atForm);
        this.load();
      });
  }

  ngOnInit(): void {
    for (const field of this.config().fields) {
      this.groupOf(field).addControl(field.key, fieldControl(field));
    }
    this.disableHidden();
    this.form.controls.attributes.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.disableHidden());
    this.editing.set(this.atForm || !this.id());
    this.load();
  }

  /** Reads everything, in place of anything typed. */
  load(): void {
    this.loading.set(true);
    this.reads.next();
  }

  /** Reads what is around the entry and what uses it, and leaves the form alone. */
  refresh(): void {
    this.changes.update((n) => n + 1);
    this.readAround();
  }

  /** Reads what is around the entry, and leaves the form alone. */
  protected readAround(): void {
    this.reads.next();
  }

  /**
   * Answers whether the entry that is open now is still open. What was sent for an entry goes on after the person has
   * left it, and must not touch the page that they are on then.
   */
  protected stillHere(): () => boolean {
    const visit = this.visit;
    const id = this.id();
    return () => !this.destroyRef.destroyed && this.visit === visit && this.id() === id;
  }

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  control(key: string): FormControl {
    const { attributes, links } = this.form.controls;
    return (attributes.controls[key] ?? links.controls[key]) as FormControl;
  }

  edit(): void {
    this.editing.set(true);
    this.focus(() => this.host.nativeElement.querySelector('form :is(input, textarea)'));
  }

  cancel(): void {
    const entry = this.entry();
    if (!entry) {
      void this.router.navigate([this.route()]);
      return;
    }
    this.show(entry);
    this.stopEditing(entry.id);
  }

  save(): void {
    clearApiErrors(this.form);
    this.form.markAllAsTouched();
    this.formErrors.set([]);
    if (this.form.invalid || this.refuses()) {
      this.focusError();
      return;
    }
    if (this.saving()) return;
    const entry = this.entry();
    const api = this.definitions.for(this.config().type);
    const input = this.input(entry);
    const here = this.stillHere();
    this.saving.set(true);
    this.conflict.set(false);
    (entry
      ? api.update(entry.id, input, entry.version)
      : api.create({ ...input, code: this.form.controls.code.value })
    ).subscribe({
      next: (saved) => {
        this.notifications.success('definitions.form.saved');
        if (!here()) return;
        this.saving.set(false);
        if (entry) {
          this.show(saved);
          this.refresh();
          this.stopEditing(saved.id);
        } else {
          this.form.markAsPristine();
          void this.router.navigate([this.route(), saved.id]);
        }
      },
      error: (error: ApiError) => {
        if (!here()) {
          this.tellNotSaved(input, error);
          return;
        }
        this.saving.set(false);
        this.errorArgs.set(error.args ?? {});
        if (error.code === 'common.concurrency_conflict') {
          this.conflict.set(true);
        } else {
          this.formErrors.set(refuseDefinition(this.form, error));
          this.focusError();
        }
      },
    });
  }

  toggle(entry: DefinitionDetails): Promise<void> {
    return this.act(this.actions.toggle(this.config().type, entry), () => this.load());
  }

  markReviewed(entry: DefinitionDetails): Promise<void> {
    return this.act(this.actions.review(this.config().type, entry), () => this.load());
  }

  /** The API refuses an entry that came into use since, and the message says so. */
  remove(entry: DefinitionDetails): Promise<void> {
    return this.act(this.actions.delete(this.config().type, entry), () => {
      void this.router.navigate([this.route()]);
    });
  }

  readonly t: Translate = (key, params) => this.transloco.translate(key, params);

  private async act(done: Promise<boolean>, then: () => void): Promise<void> {
    const here = this.stillHere();
    this.acting.set(true);
    const changed = await done;
    if (!here()) return;
    if (changed) then();
    this.acting.set(false);
  }

  /** For whoever left the page: what the form would have shown. Some refusals were told already, on every page. */
  private tellNotSaved({ nameAr, nameEn }: DefinitionInput, error: ApiError): void {
    const field = error.code === 'validation.failed' ? error.errors?.[0] : undefined;
    const key = inlineApiErrorKey(field ? { ...error, code: field.code } : error);
    if (!key) return;
    this.notifications.error('catalog.cards.notSaved', {
      name: localName(this.language.code(), nameAr, nameEn),
      reason: this.t(key, field?.args ?? error.args),
    });
  }

  private stopEditing(id: string): void {
    this.editing.set(false);
    if (this.atForm) {
      void this.router.navigate([this.route(), id], { replaceUrl: true });
    } else {
      this.focus(() => this.host.nativeElement.querySelector('.edit'));
    }
  }

  private input(entry: DefinitionDetails | null): DefinitionInput {
    const { nameAr, nameEn } = this.form.getRawValue();
    const attributes: Record<string, unknown> = {};
    for (const field of this.config().fields.filter((f) => f.kind !== 'links')) {
      const control = this.control(field.key);
      const value = control.disabled ? undefined : toApiValue(field, control.value);
      if (value !== undefined) attributes[field.key] = value;
    }
    const links = this.sentLinks();
    return {
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim(),
      // These pages have no description. One that is there is kept.
      descriptionAr: entry?.descriptionAr ?? null,
      descriptionEn: entry?.descriptionEn ?? null,
      attributes,
      ...(Object.keys(links).length ? { links } : {}),
    };
  }

  /** Shows the entry as it is saved, in place of anything typed. */
  private show(entry: DefinitionDetails): void {
    this.entry.set(entry);
    this.conflict.set(false);
    this.formErrors.set([]);
    this.form.controls.code.disable();
    this.fill(entry.attributes, entry.links, entry);
  }

  private fill(
    attributes: Record<string, unknown>,
    links: Record<string, readonly { id: string }[]>,
    { code, nameAr, nameEn }: { code: string; nameAr: string; nameEn: string },
  ): void {
    const values = (kind: 'links' | 'attributes', of: (field: DefinitionField) => unknown) =>
      Object.fromEntries(
        this.config()
          .fields.filter((f) => (f.kind === 'links') === (kind === 'links'))
          .map((f) => [f.key, of(f)]),
      );
    this.form.reset({
      code,
      nameAr,
      nameEn,
      attributes: values('attributes', (f) => toFormValue(f, attributes[f.key])),
      links: values('links', (f) => (links[f.key] ?? []).map((l) => l.id)),
    });
  }

  private groupOf(field: DefinitionField): FormGroup<Record<string, AbstractControl>> {
    return field.kind === 'links' ? this.form.controls.links : this.form.controls.attributes;
  }

  private disableHidden(): void {
    const values = this.form.controls.attributes.getRawValue() as Record<string, unknown>;
    disableHidden(
      this.config().fields,
      (field) => this.control(field.key),
      (field) => field.visibleWhen?.(values) ?? true,
    );
  }

  /** Moves to the first field with an error, or to a refusal that is about several fields: it can have the focus itself. */
  private focusError(): void {
    this.focus(() => {
      const first = this.host.nativeElement.querySelector<HTMLElement>(
        'form :is(.error, .refused)',
      );
      return first?.classList.contains('refused')
        ? first
        : first?.closest('.field')?.querySelector('input, textarea, button, [tabindex="0"]');
    });
  }

  private focus(find: () => HTMLElement | null | undefined): void {
    afterNextRender(() => find()?.focus(), { injector: this.injector });
  }
}
