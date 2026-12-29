import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DefinitionApis,
  DefinitionScreenConfig,
  EmptyState,
  LoadFailed,
  PageHeader,
  ReviewBadge,
  StatusBadge,
  Translate,
  localName,
  translationChanges,
} from '@shared';
import { listAll } from '@shared/definitions-ui';
import { catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { AgeRangeLinks, CatalogApi } from '../data-access/catalog.api';
import { ageSpanText } from '../ui/age-text';
import { CARDS_STYLES, EntryCard } from '../ui/entry-card';
import { Ages, Span, gapsOf, toSpans } from './spans';

const LIST = '/catalog/age-ranges';
const TEMPLATE = 'catalog.iep_template';
const GOAL = 'catalog.goal';

/** The Age ranges as cards from the youngest, with a line of text where no active range covers the ages between. */
@Component({
  selector: 'app-age-ranges-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    EntryCard,
    ReviewBadge,
    StatusBadge,
    MatButton,
    MatIcon,
    MatProgressBar,
  ],
  template: `
    <app-page-header
      [title]="'catalog.ageRanges.title' | transloco"
      [subtitle]="'catalog.ageRanges.subtitle' | transloco"
      [above]="[{ labelKey: 'nav.catalog', link: '/catalog' }]"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" [routerLink]="[list, 'new']">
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
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else if (!read()) {
      <mat-progress-bar mode="indeterminate" [attr.aria-label]="'common.loading' | transloco" />
    } @else if (rows().length === 0) {
      <div class="card">
        <app-empty-state
          [title]="'catalog.ageRanges.empty' | transloco"
          [message]="'catalog.ageRanges.emptyMessage' | transloco"
        />
      </div>
    } @else {
      @if (incomplete()) {
        <div class="incomplete">
          <app-load-failed (retry)="reload.set(reload() + 1)" />
        </div>
      }
      <ul class="cards">
        @for (row of rows(); track row.key) {
          @if (row.range; as r) {
            <li>
              <app-entry-card [route]="list" [entry]="r" [note]="row.ages" [facts]="row.facts">
                <app-status-badge [status]="r.isActive ? 'active' : 'inactive'" />
                @if (!r.isReviewed) {
                  <app-review-badge />
                }
              </app-entry-card>
            </li>
          } @else {
            <li class="gap">{{ 'catalog.ageRanges.gap' | transloco: { ages: row.ages } }}</li>
          }
        }
      </ul>
    }
  `,
  styles: [
    CARDS_STYLES,
    `
      .incomplete {
        margin-block-end: 16px;
      }
      .gap {
        grid-column: 1 / -1;
        font-weight: 500;
        color: var(--color-warning);
      }
    `,
  ],
})
export class AgeRangesPage implements OnInit {
  private readonly api = inject(CatalogApi);
  private readonly definitions = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly config = input.required<DefinitionScreenConfig>();
  /** Query parameter of the addresses from before each range had a page of its own. */
  readonly range = input<string>();

  protected readonly list = LIST;
  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected readonly reload = signal(0);
  protected readonly failed = signal(false);

  /** The ranges, each with what is linked to it, or null when that could not be read. Null until they are loaded. */
  protected readonly read = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        listAll(this.definitions.for(this.config().type)).pipe(
          map(toSpans),
          switchMap((spans) =>
            spans.length
              ? forkJoin(
                  spans.map((range) =>
                    this.api.ageRangeLinks(range.id).pipe(
                      catchError(() => of(null)),
                      map((links) => ({ range, links })),
                    ),
                  ),
                )
              : of([]),
          ),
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

  /** A card has no numbers. */
  protected readonly incomplete = computed(() => !!this.read()?.some(({ links }) => !links));

  protected readonly rows = computed(() => {
    this.translations();
    const ranges = (this.read() ?? []).map(({ range, links }) => ({
      ...this.row(range),
      range,
      facts: links ? this.factsOf(links) : [],
    }));
    const gaps = gapsOf(ranges.map((r) => r.range)).map((gap) => ({
      ...this.row(gap),
      range: null as Span | null,
      facts: [],
    }));
    return [...gaps, ...ranges].sort((a, b) => a.start - b.start);
  });

  ngOnInit(): void {
    const range = this.range();
    if (range) void this.router.navigate([LIST, range], { replaceUrl: true });
  }

  private row({ start, end, id }: Ages & { id?: string }) {
    return {
      key: id ?? `gap-${start}`,
      start,
      ages: ageSpanText(start, end, this.language.code(), this.t),
    };
  }

  private factsOf({ defaultTemplateId, kinds }: AgeRangeLinks) {
    const entries = (type: string) => kinds.find((k) => k.type === type)?.entries ?? [];
    const template = entries(TEMPLATE).find((e) => e.id === defaultTemplateId);
    return [
      {
        labelKey: 'catalog.ageRanges.cardDefault',
        text: template
          ? localName(this.language.code(), template.nameAr, template.nameEn)
          : this.t('catalog.iepTemplates.standard'),
      },
      { labelKey: 'catalog.ageRanges.cardTemplates', text: String(entries(TEMPLATE).length) },
      { labelKey: 'catalog.ageRanges.cardGoals', text: String(entries(GOAL).length) },
    ];
  }

  private readonly t: Translate = (key, params) => this.transloco.translate(key, params);
}
