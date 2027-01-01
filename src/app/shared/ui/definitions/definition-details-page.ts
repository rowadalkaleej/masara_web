import { Skeleton } from '../skeleton/skeleton';
import { JsonPipe, NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, combineLatest, map, of, startWith, switchMap, tap } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import {
  DefinitionChildren,
  DefinitionField,
  DefinitionScreenConfig,
  mayDelete,
  nameKeys,
  showsReview,
  unreviewedKey,
} from '../../definitions/definition-config';
import { formatAttribute, linkedNames, usageLabel } from '../../definitions/definition-text';
import {
  DefinitionDetails,
  DefinitionListItem,
  DefinitionRevision,
  DefinitionSummary,
} from '../../definitions/definition.models';
import { DefinitionTypes } from '../../definitions/definition-types';
import { AppDatePipe } from '../../pipes/app-date';
import { LocalNamePipe } from '../../pipes/local-name';
import { PersonNamePipe } from '../../pipes/person-name';
import { LoadFailed } from '../load-failed/load-failed';
import { BarAction } from '../page-header/title-menu';
import { PageHeader } from '../page-header/page-header';
import { TitleActions } from '../page-header/title-actions';
import { ReviewBadge } from '../review-badge/review-badge';
import { StatusBadge } from '../status-badge/status-badge';
import { Tag } from '../tag/tag';
import { DefinitionActions } from './definition-actions.service';
import { DefinitionHistory } from './definition-history';
import { listAll } from './list-all';
import { listAbove } from '../../definitions/pages-above';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { Sentence } from '../sentence/sentence';

const AUDIT_VIEW = 'audit.view';

/** A child, with its link sets when it was read from its list. */
type Child = DefinitionSummary & Pick<DefinitionListItem, 'links'>;

/**
 * A definition's page: code, names, status and review stamp with the allowed actions; tabs Overview (all
 * fields, references and links), one tab per child type, Used by, Revisions (revisioned types) and History.
 */
@Component({
  selector: 'app-definition-details-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    NgComponentOutlet,
    JsonPipe,
    TranslocoPipe,
    LoadFailed,
    PageHeader,
    ReviewBadge,
    StatusBadge,
    Tag,
    DefinitionHistory,
    AppDatePipe,
    PersonNamePipe,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatProgressBar,
    MatTabGroup,
    MatTab,
    MatTabContent,
    MatExpansionModule,
    Skeleton,
    TitleActions,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (details(); as d) {
      <app-page-header [title]="(d | localName) || d.code" [subtitle]="other(d)" [above]="above()">
        <app-title-actions
          actions
          class="actions"
          [inBar]="titleActions()"
          [menuOrder]="['review', 'own', 'toggle']"
        />
      </app-page-header>

      <div class="summary card">
        <span class="mono code" dir="ltr">{{ d.code }}</span>
        @if (d.isActive && !d.isEffectivelyActive) {
          <app-tag>{{ 'definitions.list.parentInactive' | transloco }}</app-tag>
        } @else {
          <app-status-badge [status]="d.isActive ? 'active' : 'inactive'" />
        }
        @if (showsReview(config())) {
          @if (d.reviewedAt) {
            <app-tag tone="success"
              ><app-sentence
                key="definitions.review.reviewedBy"
                [params]="{ name: (d | personName: 'reviewedBy') ?? '—' }"
              />
              · {{ d.reviewedAt | appDate }}</app-tag
            >
          } @else {
            <app-review-badge [unreviewedKey]="unreviewedKey(config())" />
          }
        }
        @if (config().revisioned) {
          <app-tag tone="information">{{
            'definitions.revisions.current' | transloco: { n: d.revision }
          }}</app-tag>
        }
        @if (d.ancestors.length) {
          <nav class="path" [attr.aria-label]="'definitions.fields.path' | transloco">
            @for (a of d.ancestors; track a.id) {
              <a [routerLink]="link(a)"
                ><bdi>{{ a | localName }}</bdi></a
              >
              ›
            }
            <span
              ><bdi>{{ d | localName }}</bdi></span
            >
          </nav>
        }
      </div>

      <div role="status">
        @for (code of config().warnings ? (d.warnings ?? []) : []; track code) {
          <div class="alert alert-warning">
            <span>{{ config().warnings!.i18n + '.' + code | transloco }}</span>
            @if (canManage() && config().warnings?.fixes?.[code]; as fix) {
              <a
                [routerLink]="[childRoute(fix.type), 'new']"
                [queryParams]="named(fix.field, d.id)"
                >{{ fix.labelKey | transloco }}</a
              >
            }
          </div>
        }
      </div>

      @if (entryTabs(); as own) {
        <ng-container *ngComponentOutlet="own.source.header ?? null; injector: own.injector" />
      }

      <mat-tab-group class="tabs" [selectedIndex]="startTab()">
        <mat-tab [label]="'definitions.tabs.overview' | transloco">
          <ng-template matTabContent>
            <dl class="card fields">
              <dt>{{ nameKeys(config()).ar | transloco }}</dt>
              <dd lang="ar">
                <bdi dir="rtl">{{ d.nameAr }}</bdi>
              </dd>
              <dt>{{ nameKeys(config()).en | transloco }}</dt>
              <dd lang="en">
                <bdi dir="ltr">{{ d.nameEn }}</bdi>
              </dd>
              @if (d.descriptionAr || d.descriptionEn) {
                <dt>{{ 'definitions.fields.description' | transloco }}</dt>
                <dd>
                  @if (d.descriptionAr) {
                    <p lang="ar" dir="rtl">{{ d.descriptionAr }}</p>
                  }
                  @if (d.descriptionEn) {
                    <p lang="en" dir="ltr">{{ d.descriptionEn }}</p>
                  }
                </dd>
              }
              @for (f of overviewFields(); track f.key) {
                @if (hasValue(d, f)) {
                  <dt>{{ f.labelKey | transloco }}</dt>
                  <dd>
                    @switch (f.kind) {
                      @case ('reference') {
                        @for (r of d.references[f.key] ?? []; track r.id) {
                          <a
                            [routerLink]="link(r)"
                            class="chip"
                            [class.muted]="!r.isEffectivelyActive"
                            >{{ r.code }} · <bdi>{{ r | localName }}</bdi></a
                          >
                        }
                      }
                      @case ('links') {
                        <div class="chips">
                          @for (r of d.links[f.key] ?? []; track r.id) {
                            <a
                              [routerLink]="link(r)"
                              class="chip"
                              [class.muted]="!r.isEffectivelyActive"
                              >{{ r.code }} · <bdi>{{ r | localName }}</bdi>&ngsp;
                              @if (!r.isEffectivelyActive) {
                                <app-tag>{{ 'status.inactive' | transloco }}</app-tag>
                              }
                            </a>
                          }
                        </div>
                      }
                      @case ('custom') {
                        @if (f.view) {
                          <ng-container
                            *ngComponentOutlet="f.view; inputs: { value: d.attributes[f.key] }"
                          />
                        } @else if (f.format) {
                          <app-sentence [names]="text(f, d.attributes[f.key])" />
                        } @else {
                          <pre>{{ d.attributes[f.key] | json }}</pre>
                        }
                      }
                      @default {
                        @if (f.bothLanguages) {
                          <p lang="ar" dir="rtl">{{ $any(d.attributes[f.key])['ar'] }}</p>
                          <p lang="en" dir="ltr">{{ $any(d.attributes[f.key])['en'] }}</p>
                        } @else {
                          <bdi [attr.dir]="f.ltr ? 'ltr' : null">{{
                            text(f, d.attributes[f.key])
                          }}</bdi>
                        }
                      }
                    }
                  </dd>
                } @else if (f.emptyKey) {
                  <dt>{{ f.labelKey | transloco }}</dt>
                  <dd class="muted">{{ f.emptyKey | transloco }}</dd>
                }
              }
              <dt>{{ 'definitions.fields.createdAt' | transloco }}</dt>
              <dd>{{ d.createdAt | appDate }}</dd>
            </dl>
          </ng-template>
        </mat-tab>

        @for (child of config().children ?? []; track child.type) {
          <mat-tab [label]="child.labelKey | transloco">
            <ng-template matTabContent>
              <div class="card">
                <div class="child-actions">
                  @if (mayAdd().has(child.type)) {
                    <a
                      matButton="filled"
                      [routerLink]="[childRoute(child.type), 'new']"
                      [queryParams]="{ parentId: d.id }"
                    >
                      <mat-icon svgIcon="add" /> {{ 'definitions.children.add' | transloco }}
                    </a>
                    @if (child.ordered && (children()[child.type] ?? []).length > 1) {
                      <button matButton="outlined" type="button" (click)="reorder(child.type)">
                        <mat-icon svgIcon="swap_vert" />
                        {{ 'definitions.order.button' | transloco }}
                      </button>
                    }
                  }
                </div>
                <ol class="children">
                  @for (c of children()[child.type] ?? []; track c.id) {
                    <li [class.muted]="!c.isEffectivelyActive">
                      <a [routerLink]="link(c)"
                        ><span class="mono" dir="ltr">{{ c.code }}</span
                        >&ngsp;<bdi>{{ c | localName }}</bdi></a
                      >
                      @if (!c.isActive) {
                        <app-tag>{{ 'status.inactive' | transloco }}</app-tag>
                      }
                      @if (child.links; as links) {
                        <span class="muted">
                          · <app-sentence [names]="linkedText(c, links)"
                        /></span>
                      }
                    </li>
                  } @empty {
                    <li class="muted">{{ 'definitions.children.none' | transloco }}</li>
                  }
                </ol>
              </div>
            </ng-template>
          </mat-tab>
        }

        @if (entryTabs(); as own) {
          @for (tab of own.source.tabs(); track tab.key) {
            <mat-tab
              [label]="
                (tab.labelKey | transloco) + (tab.count === undefined ? '' : ' (' + tab.count + ')')
              "
            >
              <ng-template matTabContent>
                <ng-container
                  *ngComponentOutlet="
                    own.source.component;
                    inputs: { tab: tab.key };
                    injector: own.injector
                  "
                />
              </ng-template>
            </mat-tab>
          }
        }

        <mat-tab [label]="'definitions.tabs.usage' | transloco">
          <ng-template matTabContent>
            <div class="card">
              @if (usageFailed()) {
                <app-load-failed (retry)="reload.set(reload() + 1)" />
              } @else if (usageTotal() === null) {
                <mat-progress-bar
                  mode="indeterminate"
                  [attr.aria-label]="'common.loading' | transloco"
                />
              } @else if (usageTotal() === 0) {
                <p>{{ 'definitions.usage.none' | transloco }}</p>
                @if (canDelete(d)) {
                  <button matButton="outlined" type="button" class="danger" (click)="remove(d)">
                    <mat-icon svgIcon="delete" /> {{ 'definitions.actions.delete' | transloco }}
                  </button>
                }
              } @else {
                <ul class="usage">
                  @for (u of usage(); track u.kind) {
                    <li>
                      <span>{{ usageLabel(u.kind) }}</span> · <strong>{{ u.count }}</strong>
                    </li>
                  }
                </ul>
                @if (config().deletable !== false) {
                  <p class="muted">{{ 'definitions.usage.cannotDelete' | transloco }}</p>
                }
              }
            </div>
          </ng-template>
        </mat-tab>

        @if (config().revisioned) {
          <mat-tab [label]="'definitions.tabs.revisions' | transloco">
            <ng-template matTabContent>
              <mat-accordion class="revisions">
                @for (r of revisions(); track r.revision) {
                  <mat-expansion-panel>
                    <mat-expansion-panel-header>
                      <mat-panel-title>{{
                        'definitions.revisions.number' | transloco: { n: r.revision }
                      }}</mat-panel-title>
                      <mat-panel-description
                        >{{ r.createdAt | appDate }} ·
                        <bdi>{{ (r | personName: 'createdBy') ?? '—' }}</bdi>&ngsp;
                        @if (r.changeNote) {
                          · {{ r.changeNote }}
                        }
                      </mat-panel-description>
                    </mat-expansion-panel-header>
                    <dl class="fields">
                      <dt>{{ 'definitions.fields.name' | transloco }}</dt>
                      <dd>
                        <bdi>{{ $any(r.content)['nameAr'] }}</bdi> ·
                        <bdi>{{ $any(r.content)['nameEn'] }}</bdi>
                      </dd>
                      @for (f of config().fields; track f.key) {
                        @if (
                          f.kind !== 'links' &&
                          f.kind !== 'reference' &&
                          revisionValue(r, f.key) !== undefined
                        ) {
                          <dt>{{ f.labelKey | transloco }}</dt>
                          <dd>
                            @if (f.kind === 'custom' && f.view) {
                              <ng-container
                                *ngComponentOutlet="
                                  f.view;
                                  inputs: { value: revisionValue(r, f.key) }
                                "
                              />
                            } @else {
                              <app-sentence [names]="text(f, revisionValue(r, f.key))" />
                            }
                          </dd>
                        }
                      }
                    </dl>
                  </mat-expansion-panel>
                }
              </mat-accordion>
            </ng-template>
          </mat-tab>
        }

        @if (canViewHistory()) {
          <mat-tab [label]="'audit.history' | transloco">
            <!-- Read with the page, not once it is opened: then the tab would go away from under the click. -->
            <app-definition-history
              [config]="config()"
              [id]="d.id"
              [version]="version()"
              (refused)="historyRefused.set(true)"
            />
          </mat-tab>
        }
      </mat-tab-group>
    } @else if (failed()) {
      <app-page-header [title]="config().i18n + '.title' | transloco" [above]="above()" />
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .actions,
    .child-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-block-end: 8px;
    }
    .summary {
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
    }
    .code {
      font-size: 14px;
      font-weight: 600;
    }
    .summary + [role='status'] {
      margin-block-start: 16px;
    }
    .path {
      font-size: 13px;
      color: var(--color-text-muted);
    }
    .tabs {
      margin-block-start: 16px;
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(10rem, 14rem) 1fr;
      gap: 8px 16px;
      margin: 0;
    }
    dt {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
    }
    dd p {
      margin: 0 0 4px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      display: inline-flex;
      gap: 4px;
      align-items: center;
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      text-decoration: none;
      font-size: 13px;
    }
    .children {
      margin: 0;
      padding-inline-start: 1.5rem;
    }
    .children li {
      padding: 4px 0;
    }
    .usage {
      margin: 0;
    }
    .danger {
      color: var(--color-danger);
    }
    @media (max-width: 640px) {
      .fields {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DefinitionDetailsPage {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly auth = inject(AuthService);
  private readonly actions = inject(DefinitionActions);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  readonly config = input.required<DefinitionScreenConfig>();
  readonly id = input.required<string>();
  /** From the query: the entry's own tab to open first, by its key. */
  readonly tab = input<string>();

  protected readonly reload = signal(0);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly above = computed(() => listAbove(this.config(), this.types));
  private readonly injector = inject(Injector);
  protected readonly entryTabs = computed(() => {
    const type = this.config().entryTabs;
    return type
      ? untracked(() => {
          const injector = Injector.create({ providers: [type], parent: this.injector });
          return { injector, source: injector.get(type) };
        })
      : null;
  });
  protected readonly startTab = computed(() => {
    const tabs = this.entryTabs()?.source.tabs() ?? [];
    const index = tabs.findIndex((t) => t.key === this.tab());
    return index < 0 ? 0 : 1 + (this.config().children?.length ?? 0) + index;
  });
  /** Changes with everything done on the page, its tabs included. */
  protected readonly version = computed(
    () => this.reload() + (this.entryTabs()?.source.changes() ?? 0),
  );

  protected readonly failed = signal(false);
  /** Null until it is read. */
  protected readonly details = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.version)]).pipe(
      switchMap(([id]) =>
        this.apis
          .for(this.config().type)
          .get(id)
          .pipe(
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

  protected readonly usageFailed = signal(false);
  /** Null until it is read, and when it could not be: not known is not the same as unused. */
  protected readonly usage = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.version)]).pipe(
      switchMap(([id]) =>
        this.apis
          .for(this.config().type)
          .usage(id)
          .pipe(
            tap(() => this.usageFailed.set(false)),
            catchError(() => {
              this.usageFailed.set(true);
              return of(null);
            }),
            startWith(null),
          ),
      ),
    ),
    { initialValue: null },
  );
  protected readonly usageTotal = computed(
    () => this.usage()?.reduce((sum, u) => sum + u.count, 0) ?? null,
  );

  protected readonly revisions = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        this.config().revisioned
          ? this.apis
              .for(this.config().type)
              .revisions(id)
              .pipe(catchError(() => of<DefinitionRevision[]>([])))
          : of<DefinitionRevision[]>([]),
      ),
    ),
    { initialValue: [] as DefinitionRevision[] },
  );

  protected readonly children = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) => {
        const kids = this.config().children ?? [];
        if (!kids.length) {
          return of({} as Record<string, Child[]>);
        }
        return combineLatest(
          kids.map((k) => this.childrenOf(id, k).pipe(catchError(() => of<Child[]>([])))),
        ).pipe(
          switchMap((lists) =>
            of(
              Object.fromEntries(
                kids.map((k, i) => [k.type, [...lists[i]].sort((a, b) => a.sequence - b.sequence)]),
              ),
            ),
          ),
        );
      }),
    ),
    { initialValue: {} as Record<string, Child[]> },
  );

  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected canDelete(d: DefinitionDetails): boolean {
    return mayDelete(this.config(), d, (p) => this.auth.hasPermission(p));
  }
  /** The child types this user may add and order. A type of this module may ask for another permission than this one. */
  protected readonly mayAdd = computed(
    () =>
      new Set(
        (this.config().children ?? [])
          .filter((child) =>
            this.auth.hasPermission(child.manage ?? this.config().permissions.manage),
          )
          .map((child) => child.type),
      ),
  );
  protected readonly overviewFields = computed(() =>
    this.config().fields.filter((f) => f.onOverview !== false),
  );
  protected readonly nameKeys = nameKeys;
  protected readonly showsReview = showsReview;
  protected readonly unreviewedKey = unreviewedKey;
  protected readonly canReview = computed(() => {
    const review = this.config().permissions.review;
    return !!review && this.auth.hasPermission(review);
  });
  /** The main one first. */
  protected readonly titleActions = computed<BarAction[]>(() => {
    const d = this.details();
    if (!d) return [];
    const canManage = this.canManage();
    const { alwaysActive, moreActions } = this.config();
    const own = moreActions?.details;
    const edit = canManage && {
      key: 'edit',
      labelKey: 'definitions.actions.edit',
      icon: 'edit',
      isMain: true,
      link: ['edit'],
    };
    const ofItsOwn = canManage &&
      !!own && { key: 'own', labelKey: own.labelKey, icon: own.icon, link: [own.route] };
    const toggle = canManage &&
      !(d.isActive && alwaysActive?.(d)) && {
        key: 'toggle',
        labelKey: d.isActive ? 'definitions.actions.deactivate' : 'definitions.actions.activate',
        menuIcon: d.isActive ? 'block' : 'check_circle',
        run: () => void this.toggle(d),
      };
    const review = this.canReview() &&
      !d.reviewedAt && {
        key: 'review',
        labelKey: 'definitions.actions.review',
        icon: 'verified',
        run: () => void this.markReviewed(d),
      };
    const all: (BarAction | false)[] = [edit, ofItsOwn, toggle, review];
    return all.filter((action) => action !== false);
  });
  /** By the answer of the API: it asks for the permission in the whole organization, not in a branch. */
  protected readonly historyRefused = signal(false);
  protected readonly canViewHistory = computed(
    () => this.auth.permissions().has(AUDIT_VIEW) && !this.historyRefused(),
  );

  constructor() {
    effect(() => {
      const id = this.id();
      const tabs = this.entryTabs();
      untracked(() => tabs?.source.read(this.config().type, id));
    });
    effect(() => {
      const entry = this.details();
      const tabs = this.entryTabs();
      if (entry) untracked(() => tabs?.source.show?.(entry));
    });
  }

  protected other(d: DefinitionDetails): string {
    return this.lang() === 'ar' ? d.nameEn : d.nameAr;
  }

  protected link(d: DefinitionSummary): unknown[] {
    const info = this.types.find(d.type);
    return info ? [info.route, d.id] : [];
  }

  /** The query parameters that start a new entry with this one in its `field`. */
  protected named(field: string, id: string): Record<string, string> {
    return { [field]: id };
  }

  protected childRoute(type: string): string {
    return this.types.get(type).route;
  }

  protected usageLabel(kind: string): string {
    return usageLabel(kind, this.types, this.t);
  }

  protected hasValue(d: DefinitionDetails, f: DefinitionField): boolean {
    if (f.kind === 'links') return f.onForm !== false && (d.links?.[f.key] ?? []).length > 0;
    if (f.kind === 'reference') return (d.references?.[f.key] ?? []).length > 0;
    const v = d.attributes?.[f.key];
    return v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);
  }

  /** The lookup has no link sets, so children shown with one are read from their list. */
  private childrenOf(parentId: string, { type, links }: DefinitionChildren): Observable<Child[]> {
    const api = this.apis.for(type);
    return links
      ? listAll(api, { parentId, sort: 'code' }).pipe(
          map((rows) => rows.map((row) => ({ ...row, type }))),
        )
      : api.lookup({ parentId, includeInactive: true, limit: 200 });
  }

  protected linkedText(child: Child, links: { key: string; emptyKey: string }): string {
    const names = linkedNames(child.links?.[links.key] ?? [], this.t, this.lang());
    return names || this.t(links.emptyKey);
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);

  protected text(f: DefinitionField, value: unknown): string {
    return value === undefined || value === null
      ? '—'
      : formatAttribute(f, value, this.t, this.lang());
  }

  protected revisionValue(r: DefinitionRevision, key: string): unknown {
    const attributes = (r.content['attributes'] ?? {}) as Record<string, unknown>;
    return attributes[key];
  }

  private async toggle(d: DefinitionDetails): Promise<void> {
    if (await this.actions.toggle(this.config().type, d)) {
      this.reload.update((n) => n + 1);
    }
  }

  private async markReviewed(d: DefinitionDetails): Promise<void> {
    if (await this.actions.review(this.config().type, d)) {
      this.reload.update((n) => n + 1);
    }
  }

  protected async remove(d: DefinitionDetails): Promise<void> {
    if (await this.actions.delete(this.config().type, d)) {
      void this.router.navigate([this.types.get(this.config().type).route]);
    }
  }

  protected async reorder(type: string): Promise<void> {
    const items = (this.children()[type] ?? []).map((c) => ({ ...c, isActive: c.isActive }));
    if (await this.actions.reorder(type, this.id(), items)) {
      this.reload.update((n) => n + 1);
    }
  }
}
