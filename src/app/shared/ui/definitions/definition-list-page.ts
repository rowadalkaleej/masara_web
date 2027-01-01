import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { AuthService, EffectiveSettingsService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, firstValueFrom, of, tap, switchMap } from 'rxjs';
import { Loaded } from '../../data/loaded';
import { DefinitionApis } from '../../definitions/definition.api';
import {
  DefinitionScreenConfig,
  mayDelete,
  nameKeys,
  showsReview,
  unreviewedKey,
} from '../../definitions/definition-config';
import { formatAttribute, linkedNames } from '../../definitions/definition-text';
import {
  DefinitionListItem,
  DefinitionListQuery,
  DefinitionSummary,
} from '../../definitions/definition.models';
import { DefinitionTypes } from '../../definitions/definition-types';
import { translationChanges } from '../../i18n/translation-changes';
import { LocalNamePipe } from '../../pipes/local-name';
import { DataTable, DataTableColumn, PageQuery } from '../data-table/data-table';
import { EmptyState } from '../empty-state/empty-state';
import { PageHeader } from '../page-header/page-header';
import { focusAfterRemoval } from '../removal-focus/removal-focus';
import { ReviewBadge } from '../review-badge/review-badge';
import { StatusBadge } from '../status-badge/status-badge';
import { Tag } from '../tag/tag';
import { DefinitionActions } from './definition-actions.service';
import { DefinitionPicker } from '../fields/definition-picker';
import { moduleAbove } from '../../definitions/pages-above';
import { MenuFocusDirective } from '../../directives/menu-focus.directive';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { Sentence } from '../sentence/sentence';

const NO_MARKS: ReadonlyMap<string, string> = new Map();

/**
 * The list screen of any config-driven definition type: search, status, review and attribute filters, a parent
 * filter for tree types, server paging and sorting, and the row actions the user may take.
 */
@Component({
  selector: 'app-definition-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    ReviewBadge,
    StatusBadge,
    Tag,
    LocalNamePipe,
    DefinitionPicker,
    MatButton,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="config().i18n + '.title' | transloco"
      [subtitle]="config().i18n + '.subtitle' | transloco"
      [above]="above()"
    >
      <div actions class="actions">
        @if (canManage() && canReorder()) {
          <button matButton="outlined" type="button" (click)="reorder()">
            <mat-icon svgIcon="swap_vert" />
            {{ 'definitions.order.button' | transloco }}
          </button>
        }
        @if (canManage() && config().moreActions?.list; as action) {
          <a matButton="outlined" [routerLink]="action.route">
            <mat-icon [svgIcon]="action.icon" />
            {{ action.labelKey | transloco }}
          </a>
        }
        @if (canManage()) {
          <a
            matButton="filled"
            routerLink="new"
            [queryParams]="parentFilter() ? { parentId: parentFilter() } : {}"
          >
            <mat-icon svgIcon="add" />
            {{ config().i18n + '.new' | transloco }}
          </a>
        }
      </div>
    </app-page-header>

    @if (config().noteKey; as note) {
      <div class="alert alert-info">{{ note | transloco }}</div>
    }
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }

    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="setFilter(search, $event)"
          [placeholder]="'definitions.list.search' | transloco"
          [attr.aria-label]="'common.search' | transloco"
        />
      </mat-form-field>
      @if (config().parent; as parent) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{ parent.labelKey | transloco }}</span>
          <app-definition-picker
            class="parent-filter"
            [type]="parent.types[0]"
            [ngModel]="parentFilter()"
            (ngModelChange)="setParent($event)"
            [label]="parent.labelKey | transloco"
            [placeholder]="'definitions.list.any' | transloco"
          />
        </div>
      }
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'definitions.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="status()"
            (ngModelChange)="setFilter(status, $event)"
            [aria-label]="'definitions.fields.status' | transloco"
          >
            <mat-option [value]="null">{{ 'definitions.list.allStatuses' | transloco }}</mat-option>
            <mat-option value="active">{{ 'status.active' | transloco }}</mat-option>
            <mat-option value="inactive">{{ 'status.inactive' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      @if (config().permissions.review) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'definitions.review.label' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="review()"
              (ngModelChange)="setFilter(review, $event)"
              [aria-label]="'definitions.review.label' | transloco"
            >
              <mat-option [value]="null">{{ 'definitions.review.all' | transloco }}</mat-option>
              <mat-option value="needed">{{ unreviewedKey(config()) | transloco }}</mat-option>
              <mat-option value="done">{{ 'definitions.review.done' | transloco }}</mat-option>
            </mat-select>
          </mat-form-field>
        </div>
      }
      @for (f of filterFields(); track f.key) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{ f.labelKey | transloco }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="attributeFilters()[f.key] ?? null"
              (ngModelChange)="setAttributeFilter(f.key, $event)"
              [aria-label]="f.labelKey | transloco"
            >
              <mat-option [value]="null">{{ 'definitions.list.any' | transloco }}</mat-option>
              @for (o of f.options ?? []; track o) {
                <mat-option [value]="o">{{ f.optionsKey + '.' + o | transloco }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      }
      @for (f of referenceFilters(); track f.key) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{ f.labelKey | transloco }}</span>
          <app-definition-picker
            [type]="f.targetType!"
            [ngModel]="attributeFilters()[f.key] ?? null"
            (ngModelChange)="setAttributeFilter(f.key, $event)"
            [label]="f.labelKey | transloco"
            [placeholder]="'definitions.list.any' | transloco"
          />
        </div>
      }
    </div>

    <app-data-table
      [name]="config().i18n + '.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [sort]="paging().sort"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <a [routerLink]="row.id" dir="ltr" class="mono">{{ row.code }}</a>
          }
          @case ('name') {
            <span [class.muted]="!row.isEffectivelyActive" [title]="other(row)"
              ><bdi>{{ row | localName }}</bdi></span
            >
            @if (marks().get(row.id); as mark) {
              <app-tag class="mark" tone="waiting">{{ mark | transloco }}</app-tag>
            }
          }
          @case ('parent') {
            <bdi>{{ parentName(row.parentId) }}</bdi>
          }
          @case ('childCount') {
            @if (row.childCount) {
              {{ row.childCount }}
            } @else {
              <app-tag>{{ 'definitions.list.none' | transloco }}</app-tag>
            }
          }
          @case ('review') {
            <app-review-badge
              [reviewed]="row.isReviewed"
              [unreviewedKey]="unreviewedKey(config())"
            />
          }
          @case ('status') {
            @if (row.isActive && !row.isEffectivelyActive) {
              <app-tag>{{ 'definitions.list.parentInactive' | transloco }}</app-tag>
            } @else {
              <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
            }
          }
          @case ('actions') {
            <button
              matIconButton
              type="button"
              #rowMenu="matMenuTrigger"
              [matMenuTriggerFor]="menu"
              data-removes
              [attr.aria-label]="('common.actions' | transloco) + ' ' + row.code"
            >
              <mat-icon svgIcon="more_vert" />
            </button>
            <!-- Closed first, so that the focus comes back to its button after the question. -->
            <mat-menu #menu="matMenu" xPosition="before">
              <a mat-menu-item [routerLink]="row.id">
                <mat-icon svgIcon="visibility" />
                <span>{{ 'definitions.actions.open' | transloco }}</span>
              </a>
              @if (canManage()) {
                <a mat-menu-item [routerLink]="[row.id, 'edit']">
                  <mat-icon svgIcon="edit" />
                  <span>{{ 'definitions.actions.edit' | transloco }}</span>
                </a>
              }
              @if (canManage() && !(row.isActive && config().alwaysActive?.(row))) {
                <button mat-menu-item type="button" (click)="rowMenu.closeMenu(); toggle(row)">
                  <mat-icon [svgIcon]="row.isActive ? 'block' : 'check_circle'" />
                  <span>{{
                    (row.isActive
                      ? 'definitions.actions.deactivate'
                      : 'definitions.actions.activate'
                    ) | transloco
                  }}</span>
                </button>
              }
              @if (canReview() && !row.isReviewed) {
                <button
                  mat-menu-item
                  type="button"
                  (click)="rowMenu.closeMenu(); markReviewed(row)"
                >
                  <mat-icon svgIcon="verified" />
                  <span>{{ 'definitions.actions.review' | transloco }}</span>
                </button>
              }
              @if (canDelete(row)) {
                <button mat-menu-item type="button" (click)="rowMenu.closeMenu(); remove(row)">
                  <mat-icon svgIcon="delete" />
                  <span>{{ 'definitions.actions.delete' | transloco }}</span>
                </button>
              }
            </mat-menu>
          }
          @default {
            <app-sentence [names]="attributeText(column.field, row)" />
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'definitions.list.empty' | transloco" />
    </app-data-table>
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .parent-filter {
      min-inline-size: 14rem;
    }
    .mark {
      margin-inline-start: 8px;
    }
  `,
})
export class DefinitionListPage {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly auth = inject(AuthService);
  private readonly actions = inject(DefinitionActions);
  private readonly transloco = inject(TranslocoService);
  private readonly settings = inject(EffectiveSettingsService);

  readonly config = input.required<DefinitionScreenConfig>();
  /** Query parameter: list the children of this parent. */
  readonly parentId = input<string>();

  protected readonly search = signal('');
  protected readonly status = signal<'active' | 'inactive' | null>(null);
  protected readonly review = signal<'needed' | 'done' | null>(null);
  protected readonly parentFilterOverride = signal<string | null | undefined>(undefined);
  protected readonly parentFilter = computed(() =>
    this.parentFilterOverride() === undefined
      ? (this.parentId() ?? null)
      : this.parentFilterOverride()!,
  );
  protected readonly attributeFilters = signal<Record<string, string | null>>({});
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  private readonly parents = signal<Map<string, DefinitionSummary>>(new Map());

  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly canManage = computed(() =>
    this.auth.hasPermission(this.config().permissions.manage),
  );
  protected canDelete(row: DefinitionListItem): boolean {
    return mayDelete(this.config(), row, (p) => this.auth.hasPermission(p));
  }
  protected readonly unreviewedKey = unreviewedKey;
  protected readonly canReview = computed(() => {
    const review = this.config().permissions.review;
    return !!review && this.auth.hasPermission(review);
  });
  protected readonly canReorder = computed(
    () => !!this.config().ordered && (!this.config().parent || !!this.parentFilter()),
  );

  protected readonly filterFields = computed(() =>
    this.config().fields.filter((f) => f.filter && f.kind === 'enum'),
  );
  protected readonly referenceFilters = computed(() =>
    this.config().fields.filter((f) => f.filter && f.kind === 'reference'),
  );
  private readonly columnFields = computed(() => this.config().fields.filter((f) => f.column));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    const config = this.config();
    const columns: DataTableColumn[] = [
      { field: 'code', header: t('definitions.fields.code'), width: '9rem', sortable: true },
      { field: 'name', header: t(nameKeys(config).name), sortable: true, minWidth: '14rem' },
    ];
    if (config.parent) {
      columns.push({ field: 'parent', header: t(config.parent.labelKey) });
    }
    for (const f of this.columnFields()) {
      columns.push({
        field: f.key,
        header: t(f.columnKey ?? f.labelKey),
        noWrap: f.kind === 'enum',
      });
    }
    if (config.childCountKey) {
      columns.push({
        field: 'childCount',
        header: t(config.childCountKey),
        width: '8rem',
        numeric: true,
      });
    }
    if (showsReview(config) && this.settings.showReviewBadges()) {
      columns.push({ field: 'review', header: t('definitions.review.label'), width: '9rem' });
    }
    columns.push({ field: 'status', header: t('definitions.fields.status'), width: '8rem' });
    columns.push({ field: 'actions', header: '', width: '4rem' });
    return columns;
  });

  private readonly query = computed<DefinitionListQuery>(() => {
    const paging = this.paging();
    const config = this.config();
    return {
      ...paging,
      sort:
        paging.sort?.replace(/^(-?)name$/, this.lang() === 'ar' ? '$1nameAr' : '$1nameEn') ??
        (config.ordered ? 'sequence' : 'code'),
      search: this.search().trim(),
      status: this.status(),
      review: this.review(),
      parentId: this.parentFilter(),
      ...Object.fromEntries(
        Object.entries(this.attributeFilters()).filter(([, value]) => value !== null),
      ),
    };
  });

  protected readonly list = Loaded.paged(() =>
    this.apis
      .for(this.config().type)
      .list(this.query())
      .pipe(tap((page) => this.loadParents(page.items))),
  );

  protected readonly above = computed(() => [moduleAbove(this.config().type)]);
  private readonly injector = inject(Injector);
  /** Beside the names, by the id of the row. */
  protected readonly marks = toSignal(
    toObservable(computed(() => this.config().marks)).pipe(
      switchMap((type) => (type ? this.injector.get(type).marks() : of(NO_MARKS))),
    ),
    { initialValue: NO_MARKS },
  );

  constructor() {
    // An entry that is deleted, or no longer fits the filters, takes the button of its menu along.
    focusAfterRemoval(this.list.value);
  }

  protected setFilter<T>(target: { set(value: T): void }, value: T): void {
    target.set(value);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected setParent(id: string | null): void {
    this.parentFilterOverride.set(id ?? null);
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected setAttributeFilter(key: string, value: string | null): void {
    this.attributeFilters.update((f) => ({ ...f, [key]: value }));
    this.paging.update((p) => ({ ...p, page: 1 }));
  }

  protected other(row: DefinitionListItem): string {
    return this.lang() === 'ar' ? row.nameEn : row.nameAr;
  }

  protected parentName(id: string | null): string {
    const parent = id ? this.parents().get(id) : undefined;
    return parent ? (this.lang() === 'ar' ? parent.nameAr : parent.nameEn) : '—';
  }

  protected attributeText(key: string, row: DefinitionListItem): string {
    const field = this.columnFields().find((f) => f.key === key);
    const linked = field?.kind === 'links' ? row.links?.[key] : undefined;
    if (linked?.length) {
      return linkedNames(linked, this.t, this.lang());
    }
    const value = row.attributes?.[key];
    if (!field || value === undefined || value === null) {
      return field?.emptyKey ? this.transloco.translate(field.emptyKey) : '—';
    }
    if (field.kind === 'reference') {
      return this.parentName(value as string);
    }
    return formatAttribute(field, value, this.t, this.lang());
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);

  protected async toggle(row: DefinitionListItem): Promise<void> {
    if (await this.actions.toggle(this.config().type, row)) {
      this.list.reload();
    }
  }

  protected async markReviewed(row: DefinitionListItem): Promise<void> {
    if (await this.actions.review(this.config().type, row)) {
      this.list.reload();
    }
  }

  protected async remove(row: DefinitionListItem): Promise<void> {
    if (await this.actions.delete(this.config().type, row)) {
      this.list.reload();
    }
  }

  protected async reorder(): Promise<void> {
    const config = this.config();
    const parentId = this.parentFilter();
    const page = await firstValueFrom(
      this.apis
        .for(config.type)
        .list({ page: 1, pageSize: 100, sort: 'sequence', parentId, roots: !parentId }),
    );
    if (await this.actions.reorder(config.type, parentId, page.items)) {
      this.list.reload();
    }
  }

  /** The names of the rows' parents and of the definitions their reference columns point at. */
  private loadParents(items: DefinitionListItem[]): void {
    this.loadNames(
      this.config().parent?.types ?? [],
      items.map((i) => i.parentId),
    );
    for (const f of this.columnFields().filter((c) => c.kind === 'reference')) {
      this.loadNames(
        [f.targetType!],
        items.map((i) => i.attributes?.[f.key] as string | undefined),
      );
    }
  }

  private loadNames(types: readonly string[], all: (string | null | undefined)[]): void {
    const known = this.parents();
    const ids = [...new Set(all.filter((id): id is string => !!id))].filter((id) => !known.has(id));
    if (!ids.length) {
      return;
    }
    for (const type of types) {
      if (!this.types.find(type)) continue;
      this.apis
        .for(type)
        .lookup({ ids, includeInactive: true, limit: ids.length })
        .pipe(catchError(() => of<DefinitionSummary[]>([])))
        .subscribe((rows) =>
          this.parents.update((m) => {
            const next = new Map(m);
            rows.forEach((r) => next.set(r.id, r));
            return next;
          }),
        );
    }
  }
}
