import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { AuthService, injectNavViewer, isNavVisible } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  DefinitionTypes,
  FormField,
  PageHeader,
  hasWords,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, map, merge, of, scan } from 'rxjs';
import * as C from '../configs/catalog-configs';
import { P } from '../data-access/permissions';

/** A page of the catalog that is no list of entries. */
interface CatalogPage {
  labelKey: string;
  route: string;
  anyOf?: readonly string[];
  organizationWide?: readonly string[];
}

/** Every list and page of the catalog, by what it is for. */
const GROUPS: readonly {
  labelKey: string;
  entries: readonly (DefinitionScreenConfig | CatalogPage)[];
}[] = [
  {
    labelKey: 'catalog.nav.student',
    entries: [
      C.MEDICAL_CATEGORIES,
      C.MEDICAL_DIAGNOSES,
      C.DISCIPLINES,
      C.CHECKLISTS,
      C.TOOLS,
      C.ASSESSMENT_TYPES,
      C.AGE_RANGES,
      C.SUPPORT_LEVELS,
    ],
  },
  {
    labelKey: 'catalog.nav.skills',
    entries: [
      C.DOMAINS,
      C.SKILL_AREAS,
      C.SKILL_ITEMS,
      C.GOALS,
      C.OBJECTIVES,
      C.SKILL_CATEGORIES,
      C.DEVELOPMENTAL_LEVELS,
      C.SKILLS,
    ],
  },
  {
    labelKey: 'catalog.nav.plan',
    entries: [
      C.IEP_TEMPLATES,
      C.PLAN_TYPES,
      C.SESSION_FORMS,
      C.SERVICES,
      {
        labelKey: 'catalog.branchServices.title',
        route: '/catalog/branch-services',
        anyOf: [P.branchServicesView],
      },
      C.SPECIALIZATIONS,
      C.ACCOMMODATIONS,
      C.TEACHING_STRATEGIES,
      C.ASSISTIVE_TOOL_CATEGORIES,
      C.ASSISTIVE_TOOLS,
    ],
  },
  {
    labelKey: 'catalog.nav.measurement',
    entries: [C.RATING_MEANINGS, C.EVALUATION_SCALES, C.MEASUREMENT_METHODS],
  },
  {
    labelKey: 'catalog.nav.review',
    entries: [
      { labelKey: 'catalog.standardSet.title', route: '/catalog/standard-set' },
      { labelKey: 'catalog.gaps.title', route: '/catalog/gaps' },
      {
        labelKey: 'catalog.ownText.title',
        route: '/catalog/own-text',
        anyOf: [P.specialEducationManage],
      },
      {
        labelKey: 'definitions.history.title',
        route: '/catalog/history',
        organizationWide: [P.auditView],
      },
    ],
  },
];

/**
 * The first page of the catalog: its lists and pages in groups, with a search by name. A list says how many
 * entries it has, and how many of them are not reviewed yet, once its API has answered.
 */
@Component({
  selector: 'app-catalog-start',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    MatFormField,
    MatPrefix,
    MatIcon,
    MatInput,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'catalog.title' | transloco"
      [subtitle]="'catalog.subtitle' | transloco"
    />
    <search class="search">
      <app-form-field [label]="'catalog.start.search' | transloco" for="catalog-search">
        <mat-form-field>
          <mat-icon matPrefix svgIcon="search" />
          <input
            matInput
            id="catalog-search"
            type="search"
            autocomplete="off"
            [placeholder]="'catalog.start.example' | transloco"
            (input)="term.set(box.value)"
            #box
          />
        </mat-form-field>
      </app-form-field>
    </search>
    <p class="cdk-visually-hidden" role="status">
      @if (term().trim()) {
        {{ 'catalog.start.found' | transloco: { n: found() } }}
      }
    </p>
    <div class="groups has-gap">
      @for (group of groups(); track group.labelKey) {
        <section class="card" [attr.aria-labelledby]="group.id">
          <h2 class="card-title" [id]="group.id">{{ group.labelKey | transloco }}</h2>
          <ul role="list">
            @for (entry of group.entries; track entry.route) {
              <li>
                <a [routerLink]="entry.route">
                  <span class="name"
                    ><bdi>{{ entry.name }}</bdi></span
                  >
                  <span class="counts">
                    @let total = totals().get(entry.route);
                    @if (total !== undefined) {
                      <span>{{ 'definitions.overview.count' | transloco: { n: total } }}</span>
                    }
                    @if (unreviewed().get(entry.route); as n) {
                      <span>{{
                        (entry.isPlain
                          ? 'definitions.overview.notReviewed'
                          : 'definitions.overview.needsReview'
                        ) | transloco: { n }
                      }}</span>
                    }
                  </span>
                </a>
              </li>
            }
          </ul>
        </section>
      }
    </div>
    @if (!found()) {
      <p class="card">{{ 'catalog.start.none' | transloco }}</p>
    }
  `,
  styles: `
    .search {
      display: block;
      max-inline-size: 28rem;
      margin-block-end: 16px;
    }
    .groups {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(20rem, 100%), 1fr));
      align-items: start;
      gap: 16px;
    }
    .groups .card {
      padding: 0;
    }
    .card-title {
      margin: 0;
      padding: 12px 16px;
      border-block-end: 1px solid var(--color-border);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    a {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      min-block-size: 44px;
      padding-block: 4px;
      padding-inline: 16px;
      color: var(--color-primary-ink);
      text-decoration: none;
    }
    a:hover {
      background: var(--color-surface-muted);
    }
    a:focus-visible {
      outline-offset: -2px;
    }
    .counts {
      flex: none;
      display: grid;
      justify-items: end;
      line-height: 18px;
      font-size: 12px;
      color: var(--color-text-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class CatalogStart {
  private readonly auth = inject(AuthService);
  private readonly viewer = injectNavViewer();
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  protected readonly term = signal('');

  /** What this person may open. */
  private readonly lists = GROUPS.flatMap((group) => group.entries).filter(
    (entry): entry is DefinitionScreenConfig =>
      'type' in entry && this.auth.hasPermission(entry.permissions.view),
  );

  protected readonly groups = computed(() => {
    this.translations();
    return GROUPS.map(({ labelKey, entries }) => ({
      labelKey,
      id: labelKey.replaceAll('.', '-'),
      entries: entries
        .filter((entry) =>
          'type' in entry ? this.lists.includes(entry) : isNavVisible(entry, this.viewer),
        )
        .map((entry) => ({
          route: 'type' in entry ? this.types.get(entry.type).route : entry.route,
          name: this.transloco.translate<string>(
            'type' in entry ? `${entry.i18n}.title` : entry.labelKey,
          ),
          /** Nothing waits for a review of its entries. */
          isPlain: 'type' in entry && !!entry.reviewsImportsOnly,
        }))
        .filter((entry) => hasWords([entry.name], this.term().trim())),
    })).filter((group) => group.entries.length);
  });

  protected readonly found = computed(() =>
    this.groups().reduce((sum, group) => sum + group.entries.length, 0),
  );

  protected readonly totals = this.countsOf(this.lists);
  protected readonly unreviewed = this.countsOf(
    this.lists.filter((config) => config.permissions.review),
    { review: 'needed' },
  );

  /** How many entries each list has of this kind, by its address. A count that cannot be read is left out. */
  private countsOf(lists: readonly DefinitionScreenConfig[], filter: { review?: 'needed' } = {}) {
    const none: ReadonlyMap<string, number> = new Map();
    return toSignal(
      merge(
        ...lists.map((config) =>
          this.apis
            .for(config.type)
            .list({ page: 1, pageSize: 1, ...filter })
            .pipe(
              map((page) => [this.types.get(config.type).route, page.totalCount] as const),
              catchError(() => of(null)),
            ),
        ),
      ).pipe(scan((counts, one) => (one ? new Map([...counts, one]) : counts), none)),
      { initialValue: none },
    );
  }
}
