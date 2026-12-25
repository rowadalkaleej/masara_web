import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  DefinitionTypes,
  EmptyState,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  ReviewBadge,
  StatusBadge,
  Tag,
  inlineApiErrorKey,
  localName,
  mayDelete,
} from '@shared';
import { DefinitionActions, DefinitionHistory, listAll } from '@shared/definitions-ui';
import { catchError, combineLatest, firstValueFrom, map, of, switchMap, tap } from 'rxjs';
import { AgeRangeLinks, CatalogApi, StandardEntry } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { ageSpanText, ageText } from '../ui/age-text';
import { LAST_MONTH, Span, afterMove, moveEnd, segmentsOf, toSpans } from './ruler';

const TEMPLATE = 'catalog.iep_template';

/** What is known about one range beyond its place on the ruler. */
interface Panel {
  id: string;
  /** Null when it could not be read. */
  links: AgeRangeLinks | null;
  /** Nothing uses it, so it can be deleted. */
  unused: boolean;
}

/**
 * The Age ranges on a ruler from birth to the last age: one segment per range, so that the ages no range covers show
 * at once. The chosen segment shows its ages and what is linked to it. A maintainer moves its end there, and the range
 * that touches it follows.
 */
@Component({
  selector: 'app-age-ranges-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    ReviewBadge,
    StatusBadge,
    Tag,
    DefinitionHistory,
    MatButton,
    MatIcon,
    MatFormField,
    MatInput,
    MatProgressBar,
  ],
  template: `
    <app-page-header
      [title]="'catalog.ageRanges.title' | transloco"
      [subtitle]="'catalog.ageRanges.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" routerLink="/catalog/age-ranges/new">
            <mat-icon svgIcon="add" /> {{ 'catalog.ageRanges.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="alert alert-info">{{ 'catalog.ageRanges.note' | transloco }}</div>
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }

    @if (failed()) {
      <app-load-failed (retry)="refresh()" />
    } @else if (spans()?.length === 0) {
      <div class="card">
        <app-empty-state
          [title]="'catalog.ageRanges.empty' | transloco"
          [message]="'catalog.ageRanges.emptyMessage' | transloco"
        />
      </div>
    } @else if (!spans()) {
      <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
    } @else {
      <section class="card" [attr.aria-label]="'catalog.ageRanges.ruler' | transloco">
        @if (segments().length) {
          <ol class="ruler">
            @for (s of segments(); track s.range?.id ?? s.start) {
              <li [style.flex-grow]="s.end - s.start" [class.gap]="!s.range">
                @if (s.range; as r) {
                  <button
                    type="button"
                    class="segment"
                    [id]="'range-' + r.id"
                    [attr.aria-pressed]="r.id === selected()?.id"
                    (click)="select(r.id)"
                    (keydown)="step($event)"
                  >
                    <strong>{{ r | localName }}</strong>
                    <span>{{ span(s) }}</span>
                  </button>
                } @else {
                  <strong>{{ 'catalog.ageRanges.gap' | transloco }}</strong>
                  <span>{{ span(s) }}</span>
                }
              </li>
            }
          </ol>
        } @else {
          <p>{{ 'catalog.ageRanges.noneActive' | transloco }}</p>
        }
        @if (inactive().length) {
          <h2 class="inactive-title">{{ 'catalog.ageRanges.inactive' | transloco }}</h2>
          <ul class="inactive">
            @for (r of inactive(); track r.id) {
              <li>
                <button
                  type="button"
                  class="segment"
                  [attr.aria-pressed]="r.id === selected()?.id"
                  (click)="select(r.id)"
                >
                  <strong>{{ r | localName }}</strong>
                  <span>{{ span(r) }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </section>

      @if (selected(); as r) {
        <section class="card" aria-labelledby="selected-range">
          <div class="head">
            <h2 class="card-title" id="selected-range">{{ r | localName }}</h2>
            <span class="mono" dir="ltr">{{ r.code }}</span>
            <app-status-badge [status]="r.isActive ? 'active' : 'inactive'" />
            @if (!r.isReviewed) {
              <app-review-badge />
            }
          </div>
          @if (canManage() || canDelete(r)) {
            <div class="actions">
              @if (canManage()) {
                <a matButton="outlined" [routerLink]="['/catalog/age-ranges', r.id, 'edit']">
                  <mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}
                </a>
                <button matButton="outlined" type="button" (click)="toggle(r)">
                  {{
                    (r.isActive ? 'definitions.actions.deactivate' : 'definitions.actions.activate')
                      | transloco
                  }}
                </button>
                @if (!r.isReviewed) {
                  <button matButton="outlined" type="button" (click)="markReviewed(r)">
                    <mat-icon svgIcon="verified" /> {{ 'definitions.actions.review' | transloco }}
                  </button>
                }
              }
              @if (canDelete(r) && panel()?.unused) {
                <button matButton="outlined" type="button" class="danger" (click)="remove(r)">
                  <mat-icon svgIcon="delete" /> {{ 'definitions.actions.delete' | transloco }}
                </button>
              }
            </div>
          }

          <dl>
            <dt>{{ 'catalog.ageRanges.start' | transloco }}</dt>
            <dd>{{ age(r.start) }}</dd>
            <dt>{{ 'catalog.ageRanges.end' | transloco }}</dt>
            <dd>{{ age(r.end) }}</dd>
          </dl>

          @if (canManage() && r.isActive) {
            <form class="end" (ngSubmit)="saveEnd(r)" novalidate>
              <label for="end">{{ 'catalog.ageRanges.moveEnd' | transloco }}</label>
              <div class="end-row">
                <button matButton="outlined" type="button" (click)="shift(r, -12)">
                  {{ 'catalog.ageRanges.yearLess' | transloco }}
                </button>
                <mat-form-field>
                  <input
                    matInput
                    id="end"
                    name="end"
                    type="number"
                    dir="ltr"
                    [min]="r.start + 1"
                    [max]="lastMonth"
                    aria-describedby="end-effect"
                    [attr.aria-invalid]="!!endError()"
                    [ngModel]="draft() === undefined ? r.end : draft()"
                    (ngModelChange)="edit($event)"
                  />
                </mat-form-field>
                <button matButton="outlined" type="button" (click)="shift(r, 12)">
                  {{ 'catalog.ageRanges.yearMore' | transloco }}
                </button>
                @if (draft() !== undefined) {
                  <button matButton type="button" (click)="edit(undefined)">
                    {{ 'common.cancel' | transloco }}
                  </button>
                  <button matButton="filled" type="submit" [disabled]="saving() || !!endError()">
                    {{ 'common.save' | transloco }}
                  </button>
                }
              </div>
              <div id="end-effect" role="status">
                @if (endError(); as e) {
                  <p class="error">{{ e.key | transloco: e.params }}</p>
                } @else if (move(); as m) {
                  <p>
                    {{ 'catalog.ageRanges.newEnd' | transloco: { age: age(m.end) } }}
                    @if (m.next; as next) {
                      {{
                        'catalog.ageRanges.nextFollows' | transloco: { name: (next | localName) }
                      }}
                    }
                  </p>
                }
              </div>
            </form>
          }

          <h3>{{ 'catalog.ageRanges.linked' | transloco }}</h3>
          @if (panel(); as p) {
            @if (p.links) {
              @for (k of linkedKinds(); track k.type) {
                <h4>{{ k.labelKey | transloco }} ({{ k.entries.length }})</h4>
                <ul class="linked">
                  @for (e of k.entries; track e.id) {
                    <li>
                      <a [routerLink]="[k.route, e.id]"
                        ><span class="mono" dir="ltr">{{ e.code }}</span> {{ e | localName }}</a
                      >
                      @if (!e.isEffectivelyActive) {
                        <app-tag>{{ 'status.inactive' | transloco }}</app-tag>
                      }
                      @if (k.type === templateType) {
                        @if (e.id === p.links.defaultTemplateId) {
                          <app-tag tone="primary">{{
                            'catalog.ageRanges.defaultTemplate' | transloco
                          }}</app-tag>
                        } @else if (canManage() && e.isActive) {
                          <button
                            matButton
                            type="button"
                            [disabled]="saving()"
                            [attr.aria-label]="
                              ('catalog.ageRanges.makeDefault' | transloco) + ' ' + (e | localName)
                            "
                            (click)="makeDefault(r, e)"
                          >
                            {{ 'catalog.ageRanges.makeDefault' | transloco }}
                          </button>
                        }
                      }
                    </li>
                  }
                </ul>
              } @empty {
                <p class="muted">{{ 'catalog.ageRanges.noneLinked' | transloco }}</p>
              }
            } @else {
              <app-load-failed (retry)="refresh()" />
            }
          }

          @if (canViewHistory()) {
            <button
              matButton
              type="button"
              [attr.aria-expanded]="showHistory()"
              (click)="showHistory.set(!showHistory())"
            >
              {{ 'audit.history' | transloco }}
            </button>
            @if (showHistory()) {
              <app-definition-history [config]="config()" [id]="r.id" [version]="reload()" />
            }
          }
        </section>
      }
    }
  `,
  styles: `
    ol,
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ruler {
      display: flex;
      gap: 4px;
      overflow-x: auto;
      padding: 4px;
    }
    .ruler li {
      flex: 1 0 8rem;
      display: flex;
      flex-direction: column;
    }
    .ruler span,
    .inactive span {
      font-size: 13px;
    }
    .gap {
      padding: 8px 12px;
      border: 1px dashed var(--color-border-strong);
      border-radius: var(--radius-sm);
      color: var(--color-text-muted);
    }
    .segment {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      padding: 8px 12px;
      border: 1px solid var(--color-primary);
      border-radius: var(--radius-sm);
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .segment[aria-pressed='true'] {
      background: var(--color-primary);
      color: #fff;
    }
    .inactive-title {
      margin: 16px 0 8px;
      font-size: 17px;
      line-height: 24px;
    }
    .inactive {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .inactive .segment {
      border-style: dashed;
    }
    .head,
    .actions,
    .end-row,
    .linked li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
    }
    .head .card-title {
      margin: 0;
    }
    .actions {
      margin-block-start: 12px;
    }
    .danger {
      color: var(--color-danger);
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 16px;
      margin: 16px 0;
    }
    dt,
    .end label {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
    }
    .end-row {
      margin-block-start: 8px;
    }
    .end-row mat-form-field {
      inline-size: 8rem;
    }
    .error {
      color: var(--color-danger);
      font-weight: 500;
    }
    h3 {
      margin: 24px 0 8px;
      font-size: 17px;
      line-height: 24px;
    }
    h4 {
      margin: 12px 0 4px;
      font-size: 14px;
    }
    .linked li {
      min-block-size: 40px;
    }
  `,
})
export class AgeRangesPage implements HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly actions = inject(DefinitionActions);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);

  readonly config = input.required<DefinitionScreenConfig>();
  /** From the route, when a link to one range was opened. */
  readonly id = input<string>();
  /** Query parameter: the range chosen since. It is still chosen on the way back from a linked entry. */
  readonly range = input<string>();

  protected readonly templateType = TEMPLATE;
  protected readonly lastMonth = LAST_MONTH;
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected readonly canViewHistory = computed(() => this.auth.hasPermission(P.auditView));
  protected readonly reload = signal(0);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly showHistory = signal(false);
  /** The end being tried in months: null when it is no number, undefined when none is. */
  protected readonly draft = signal<number | null | undefined>(undefined);
  /** Why the API refused the end. */
  private readonly refused = signal<{ key: string; params: Record<string, unknown> } | null>(null);

  /** Null until they are loaded. */
  protected readonly spans = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        listAll(this.definitions.for(this.config().type)).pipe(
          map(toSpans),
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );
  private readonly active = computed(() => (this.spans() ?? []).filter((r) => r.isActive));
  protected readonly inactive = computed(() => (this.spans() ?? []).filter((r) => !r.isActive));

  protected readonly selected = computed((): Span | null => {
    const id = this.range() ?? this.id();
    const spans = this.spans() ?? [];
    return spans.find((r) => r.id === id) ?? this.active()[0] ?? spans[0] ?? null;
  });
  private readonly selectedId = computed(() => this.selected()?.id ?? null);

  private readonly read = toSignal(
    combineLatest([toObservable(this.selectedId), toObservable(this.reload)]).pipe(
      switchMap(([id]) => (id ? this.readPanel(id) : of(null))),
    ),
    { initialValue: null },
  );
  /** Null while another range is being read. */
  protected readonly panel = computed(() => {
    const panel = this.read();
    return panel?.id === this.selectedId() ? panel : null;
  });

  protected readonly move = computed(() => {
    const draft = this.draft();
    const range = this.selected();
    return draft === undefined || !range?.isActive ? null : moveEnd(this.active(), range, draft);
  });
  protected readonly endError = computed(() => {
    const move = this.move();
    return move?.error
      ? { key: move.error, params: move.other ? { overlaps: move.other } : {} }
      : this.refused();
  });
  /** The ruler as it will be, while an end that can be saved is tried. */
  protected readonly segments = computed(() => {
    const move = this.move();
    return segmentsOf(move ? afterMove(this.active(), this.selected()!, move) : this.active());
  });

  protected readonly linkedKinds = computed(() =>
    (this.panel()?.links?.kinds ?? [])
      .filter((k) => k.entries.length)
      .map((k) => {
        const info = this.types.find(k.type);
        return {
          ...k,
          route: info?.route ?? `/catalog/${k.segment}`,
          labelKey: info?.labelKey ?? k.type,
        };
      }),
  );

  /** For the unsaved-changes guard. */
  hasUnsavedChanges(): boolean {
    return this.draft() !== undefined;
  }

  protected canDelete(range: Span): boolean {
    return mayDelete(this.config(), range, (p) => this.auth.hasPermission(p));
  }

  protected age(months: number): string {
    return ageText(months, this.language.code(), this.t);
  }

  protected span({ start, end }: { start: number; end: number }): string {
    return ageSpanText(start, end, this.language.code(), this.t);
  }

  protected select(id: string): void {
    if (id === this.selectedId()) return;
    this.edit(undefined);
    this.choose(id);
  }

  private choose(id: string): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams: { range: id },
      replaceUrl: true,
    });
  }

  /** The arrow keys go along the ruler as it is drawn, so they turn with the direction of the language. */
  protected step(event: KeyboardEvent): void {
    const segment = event.currentTarget as HTMLButtonElement;
    const buttons = [...segment.closest('.ruler')!.querySelectorAll<HTMLButtonElement>('.segment')];
    const at = buttons.indexOf(segment);
    const rtl = this.language.dir() === 'rtl';
    const to: Record<string, number> = {
      ArrowLeft: rtl ? at + 1 : at - 1,
      ArrowRight: rtl ? at - 1 : at + 1,
      Home: 0,
      End: buttons.length - 1,
    };
    if (!(event.key in to)) return;
    event.preventDefault();
    const button = buttons[to[event.key]];
    button?.focus();
    button?.click();
  }

  protected edit(end: number | null | undefined): void {
    this.refused.set(null);
    this.draft.set(end);
  }

  protected shift(range: Span, months: number): void {
    const end = (this.draft() ?? range.end) + months;
    this.edit(Math.min(Math.max(end, range.start + 1), LAST_MONTH));
  }

  protected async saveEnd(range: Span): Promise<void> {
    const move = this.move();
    if (!move || this.endError() || this.saving()) return;
    if (move.end === range.end) {
      this.edit(undefined);
      return;
    }
    const api = this.definitions.for(this.config().type);
    this.saving.set(true);
    try {
      const d = await firstValueFrom(api.get(range.id));
      const { startMonths, endMonths } = d.attributes;
      if (startMonths !== range.start || endMonths !== range.end) {
        // Someone else moved it since the ruler was read, so this end was tried on another ruler.
        this.notifications.error('definitions.errors.concurrency_conflict');
      } else {
        const { nameAr, nameEn, descriptionAr, descriptionEn, attributes, version } = d;
        const input = {
          nameAr,
          nameEn,
          descriptionAr,
          descriptionEn,
          attributes: { ...attributes, endMonths: move.end },
        };
        await firstValueFrom(api.update(range.id, input, version));
        this.notifications.success('definitions.form.saved');
      }
      this.settle(range);
    } catch (e) {
      const error = e as ApiError;
      const key = inlineApiErrorKey(
        error.code === 'validation.failed' && error.errors?.[0]
          ? { ...error, code: error.errors[0].code }
          : error,
      );
      if (key && range.id === this.selectedId()) {
        this.refused.set({ key, params: error.args ?? {} });
      } else if (key) {
        this.notifications.error(key, error.args);
      } else if (error.code === 'common.concurrency_conflict') {
        this.settle(range);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected toggle(range: Span): Promise<void> {
    return this.act(this.actions.toggle(this.config().type, range), range);
  }

  protected markReviewed(range: Span): Promise<void> {
    return this.act(this.actions.review(this.config().type, range), range);
  }

  protected remove(range: Span): Promise<void> {
    return this.act(this.actions.delete(this.config().type, range), range);
  }

  protected makeDefault(range: Span, template: StandardEntry): void {
    this.saving.set(true);
    this.api.setDefaultTemplate(range.id, template.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success('catalog.ageRanges.defaultChanged', {
          name: localName(this.language.code(), template.nameAr, template.nameEn),
        });
        this.refresh();
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        const key = inlineApiErrorKey(error);
        if (key) this.notifications.error(key, error.args);
        this.refresh();
      },
    });
  }

  protected refresh(): void {
    this.reload.update((n) => n + 1);
  }

  private async act(done: Promise<boolean>, range: Span): Promise<void> {
    if (await done) {
      // A range that was only shown for being the first stays chosen when it no longer is.
      if (range.id === this.selectedId()) this.choose(range.id);
      this.settle(range);
    }
  }

  /** Reads the ruler again after a change to a range. An end being tried on another range since then stays. */
  private settle(range: Span): void {
    if (range.id === this.selectedId()) this.edit(undefined);
    this.refresh();
  }

  private readPanel(id: string) {
    const links = this.api.ageRangeLinks(id).pipe(catchError(() => of(null)));
    const range = this.selected();
    const unused =
      range && this.canDelete(range)
        ? this.definitions
            .for(this.config().type)
            .usage(id)
            .pipe(
              map((usage) => usage.every((u) => u.count === 0)),
              catchError(() => of(false)),
            )
        : of(false);
    return combineLatest([links, unused]).pipe(
      map(([links, unused]): Panel => ({ id, links, unused })),
    );
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);
}
