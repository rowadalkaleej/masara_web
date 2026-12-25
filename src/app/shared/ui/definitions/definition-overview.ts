import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import { DefinitionScreenConfig } from '../../definitions/definition-config';
import { DefinitionTypes } from '../../definitions/definition-types';
import { PageHeader } from '../page-header/page-header';
import { Tag } from '../tag/tag';

export interface OverviewLink {
  labelKey: string;
  textKey: string;
  route: string;
  icon: string;
  anyOf?: readonly string[];
}

interface Card {
  config: DefinitionScreenConfig;
  total: number;
  needsReview: number;
}

/**
 * A module's overview: a card per definition type the user may view with its count (and, for reviewable types,
 * how many still need review, D8), plus the module's other screens.
 */
@Component({
  selector: 'app-definition-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, TranslocoPipe, RouterLink, MatIcon, Tag],
  template: `
    <app-page-header [title]="titleKey() | transloco" [subtitle]="subtitleKey() | transloco" />
    @if (links().length) {
      <ul class="grid" role="list">
        @for (l of links(); track l.route) {
          <li>
            <a class="card entry" [routerLink]="l.route">
              <mat-icon [svgIcon]="l.icon" aria-hidden="true" />
              <span>
                <strong>{{ l.labelKey | transloco }}</strong>
                <span class="muted">{{ l.textKey | transloco }}</span>
              </span>
            </a>
          </li>
        }
      </ul>
    }
    <h2 class="heading">{{ 'definitions.overview.lists' | transloco }}</h2>
    <ul class="grid" role="list">
      @for (c of cards(); track c.config.type) {
        <li>
          <a class="card entry" [routerLink]="route(c.config)">
            <mat-icon [svgIcon]="c.config.icon" aria-hidden="true" />
            <span>
              <strong>{{ c.config.i18n + '.title' | transloco }}</strong>
              <span class="muted">{{
                'definitions.overview.count' | transloco: { n: c.total }
              }}</span>
              @if (c.needsReview) {
                <app-tag tone="warning">{{
                  (c.config.reviewsImportsOnly
                    ? 'definitions.overview.notReviewed'
                    : 'definitions.overview.needsReview'
                  ) | transloco: { n: c.needsReview }
                }}</app-tag>
              }
            </span>
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    .grid {
      list-style: none;
      margin: 0 0 16px;
      padding: 0;
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    }
    .entry {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      color: inherit;
      text-decoration: none;
      block-size: 100%;
      box-sizing: border-box;
    }
    .entry > span {
      display: grid;
      gap: 4px;
      justify-items: start;
    }
    .heading {
      font-size: 16px;
      margin: 8px 0 12px;
    }
  `,
})
export class DefinitionOverview {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly auth = inject(AuthService);

  readonly configs = input.required<readonly DefinitionScreenConfig[]>();
  readonly titleKey = input.required<string>();
  readonly subtitleKey = input.required<string>();
  readonly extraLinks = input<readonly OverviewLink[]>([]);

  protected readonly links = computed(() =>
    this.extraLinks().filter((l) => !l.anyOf || this.auth.hasPermissionAny(l.anyOf)),
  );

  protected readonly cards = toSignal(
    toObservable(this.configs).pipe(
      map((configs) => configs.filter((c) => this.auth.hasPermission(c.permissions.view))),
      switchMap((configs) =>
        configs.length
          ? combineLatest(
              configs.map((config) => {
                const api = this.apis.for(config.type);
                return combineLatest([
                  api.list({ page: 1, pageSize: 1 }).pipe(map((p) => p.totalCount)),
                  config.permissions.review
                    ? api
                        .list({ page: 1, pageSize: 1, review: 'needed' })
                        .pipe(map((p) => p.totalCount))
                    : of(0),
                ]).pipe(
                  map(([total, needsReview]): Card => ({ config, total, needsReview })),
                  catchError(() => of<Card>({ config, total: 0, needsReview: 0 })),
                );
              }),
            )
          : of<Card[]>([]),
      ),
    ),
    { initialValue: [] as Card[] },
  );

  protected route(config: DefinitionScreenConfig): string {
    return this.types.get(config.type).route;
  }
}
