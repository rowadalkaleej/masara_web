import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionListQuery,
  DefinitionScreenConfig,
  EmptyState,
  LoadFailed,
  PageHeader,
  Translate,
  listText,
  localName,
  translationChanges,
  unreviewedKey,
} from '@shared';
import { listAll } from '@shared/definitions-ui';
import {
  Observable,
  catchError,
  debounceTime,
  forkJoin,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { CatalogApi } from '../data-access/catalog.api';
import { ageRangeNames } from '../ui/age-text';
import { CARDS_STYLES } from '../ui/entry-card';
import { TemplateCard } from '../ui/template-card';

const LIST = '/catalog/iep-templates';

/** What was asked for. Without a value it is still being read, or it could not be. */
interface Asked<T> {
  value: T | null;
  failed: boolean;
}
const WAITING = { value: null, failed: false };
const asked = <T>(read: Observable<T>): Observable<Asked<T>> =>
  read.pipe(
    map((value) => ({ value, failed: false })),
    catchError(() => of({ value: null, failed: true })),
    startWith(WAITING),
  );

/** The IEP templates as cards. Those of one Age range come with the ones for every age, its default first. */
@Component({
  selector: 'app-iep-templates-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    TemplateCard,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatOption,
    MatPrefix,
    MatProgressBar,
    MatSelect,
  ],
  template: `
    <app-page-header
      [title]="'catalog.iepTemplates.title' | transloco"
      [subtitle]="'catalog.iepTemplates.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.catalog', link: '/catalog' }]"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" [routerLink]="[list, 'new']">
            <mat-icon svgIcon="add" /> {{ 'catalog.iepTemplates.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="alert alert-info">{{ 'catalog.iepTemplates.note' | transloco }}</div>
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }

    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="typed()"
          (ngModelChange)="typed.set($event)"
          [placeholder]="'definitions.list.search' | transloco"
          [attr.aria-label]="'common.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'definitions.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status() ?? null"
            (ngModelChange)="filter({ status: $event })"
            [aria-label]="'definitions.fields.status' | transloco"
            [placeholder]="'definitions.list.allStatuses' | transloco"
          >
            <mat-option [value]="null">{{ 'definitions.list.allStatuses' | transloco }}</mat-option>
            <mat-option value="active">{{ 'status.active' | transloco }}</mat-option>
            <mat-option value="inactive">{{ 'status.inactive' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'definitions.review.label' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="review() ?? null"
            (ngModelChange)="filter({ review: $event })"
            [aria-label]="'definitions.review.label' | transloco"
            [placeholder]="'definitions.review.all' | transloco"
          >
            <mat-option [value]="null">{{ 'definitions.review.all' | transloco }}</mat-option>
            <mat-option value="needed">{{ unreviewedKey(config()) | transloco }}</mat-option>
            <mat-option value="done">{{ 'definitions.review.done' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'catalog.ageRanges.singular' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="chosen()"
            (ngModelChange)="filter({ ageRange: $event })"
            [aria-label]="'catalog.ageRanges.singular' | transloco"
            [placeholder]="'definitions.list.any' | transloco"
          >
            <mat-option [value]="null">{{ 'definitions.list.any' | transloco }}</mat-option>
            @for (r of ranges(); track r.id) {
              <mat-option [value]="r.id">{{ r.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      @if (chosen()) {
        <span class="muted hint">{{ 'catalog.iepTemplates.withEveryAge' | transloco }}</span>
      }
    </div>

    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
      }
      @if (rows().length) {
        <ul class="cards">
          @for (row of rows(); track row.template.id) {
            <li>
              <app-catalog-template-card
                [template]="row.template"
                [isStandard]="row.isStandard"
                [defaultOf]="row.defaultOf"
                [ages]="row.ages"
              />
            </li>
          }
        </ul>
      } @else if (!loading()) {
        <div class="card" role="status">
          <app-empty-state
            [title]="
              (filtered() ? 'catalog.iepTemplates.noMatch' : 'definitions.list.empty') | transloco
            "
          />
        </div>
      }
    }
  `,
  styles: [
    CARDS_STYLES,
    `
      .hint {
        padding-block-end: 8px;
      }
    `,
  ],
})
export class IepTemplatesPage {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly config = input.required<DefinitionScreenConfig>();
  /** Query parameters: the filters. They are still there on the way back from a template. */
  readonly search = input<string>();
  readonly status = input<string>();
  readonly review = input<string>();
  readonly ageRange = input<string>();

  protected readonly list = LIST;
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected readonly reload = signal(0);
  protected readonly unreviewedKey = unreviewedKey;
  /** What stands in the search field. It goes to the address once the person stops typing. */
  protected readonly typed = linkedSignal(() => this.search() ?? '');
  /** The API searches and filters, as in the other lists. Only the Age range is left to this page. */
  private readonly query = computed(
    () => ({
      reload: this.reload(),
      search: (this.search() ?? '').trim(),
      status: this.status() ?? null,
      review: this.review() ?? null,
    }),
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  private readonly templates = toSignal(
    toObservable(this.query).pipe(
      switchMap(({ search, status, review }) =>
        asked(
          listAll(this.definitions.for(this.config().type), {
            sort: 'code',
            search,
            status: status as DefinitionListQuery['status'],
            review: review as DefinitionListQuery['review'],
          }),
        ),
      ),
    ),
    { initialValue: WAITING },
  );
  private readonly around = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        asked(
          forkJoin({
            ranges: listAll(this.definitions.for('catalog.age_range')),
            offered: this.api.offeredTemplates(),
          }),
        ),
      ),
    ),
    { initialValue: WAITING },
  );
  protected readonly failed = computed(() => this.templates().failed || this.around().failed);
  protected readonly loading = computed(() => !this.templates().value || !this.around().value);
  protected readonly filtered = computed(
    () => !!(this.query().search || this.status() || this.review() || this.chosen()),
  );

  constructor() {
    toObservable(this.typed)
      .pipe(debounceTime(250), takeUntilDestroyed())
      .subscribe((search) => {
        // A card may have been opened meanwhile, and another navigation would stop that one.
        if (search !== (this.search() ?? '') && !this.router.currentNavigation()) {
          this.filter({ search: search || null });
        }
      });
  }

  /** From the youngest. */
  protected readonly ranges = computed(() => {
    this.translations();
    return [...(this.around().value?.ranges ?? [])]
      .sort((a, b) => Number(a.attributes['startMonths']) - Number(b.attributes['startMonths']))
      .map((r) => ({ id: r.id, name: ageRangeNames([r], this.language.code(), this.t) }));
  });
  /** Null for all of them, and for an Age range that is no longer there. */
  protected readonly chosen = computed(
    () => this.ranges().find((r) => r.id === this.ageRange())?.id ?? null,
  );

  protected readonly rows = computed(() => {
    this.translations();
    const templates = this.templates().value;
    const around = this.around().value;
    if (!templates || !around) return [];
    const { offered, ranges } = around;
    const lang = this.language.code();
    const chosen = this.chosen();
    const defaults = new Map(offered.map((o) => [o.id, o.defaultOf]));
    return templates
      .map((template) => {
        const linked = template.links?.['ageRanges'] ?? [];
        const ids = defaults.get(template.id) ?? [];
        const names = ranges
          .filter((r) => ids.includes(r.id))
          .map((r) => localName(lang, r.nameAr, r.nameEn));
        const isStandard = !!this.config().alwaysActive?.(template);
        return {
          template,
          isStandard,
          fits: !chosen || !linked.length || linked.some((r) => r.id === chosen),
          // Without a chosen range the standard one comes first, else the default of the range.
          first: chosen ? ids.includes(chosen) : isStandard,
          ages: ageRangeNames(linked, lang, this.t),
          defaultOf: names.length ? { ranges: listText(names, lang) } : null,
        };
      })
      .filter((row) => row.fits)
      .sort((a, b) => Number(b.first) - Number(a.first));
  });

  protected filter(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private readonly t: Translate = (key, params) => this.transloco.translate(key, params);
}
