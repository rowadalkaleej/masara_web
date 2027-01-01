import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionTypes,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { catchError, of, switchMap, tap } from 'rxjs';
import { CatalogApi, CatalogGap } from '../data-access/catalog.api';
import { CATALOG_ABOVE } from '../ui/pages-above';

/**
 * The catalog gaps: the links that are missing in the whole catalog. They block nothing. Each row opens the entry to
 * fix, whose page says how, and the row is gone once the link is there.
 */
@Component({
  selector: 'app-catalog-gaps-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    MatFormField,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'catalog.gaps.title' | transloco"
      [subtitle]="'catalog.gaps.subtitle' | transloco"
      [above]="above"
    />
    <div class="alert alert-info">{{ 'catalog.gaps.note' | transloco }}</div>
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
      <div class="toolbar">
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'catalog.gaps.missingLabel' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="gap() ?? null"
              (ngModelChange)="show($event)"
              [aria-label]="'catalog.gaps.missingLabel' | transloco"
            >
              <mat-option [value]="null"
                >{{ 'definitions.list.any' | transloco }} ({{ gaps()?.length ?? 0 }})</mat-option
              >
              @for (k of kinds(); track k.gap) {
                <mat-option [value]="k.gap"
                  >{{ 'catalog.gaps.missing.' + k.gap | transloco }} ({{ k.count }})</mat-option
                >
              }
            </mat-select>
          </mat-form-field>
        </div>
      </div>
      <app-data-table
        [name]="'catalog.gaps.title' | transloco"
        [columns]="columns()"
        [items]="rows()"
        [paginated]="false"
        [loading]="gaps() === null"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('code') {
              <a [routerLink]="[row.route, row.entry.id]" dir="ltr" class="mono">{{
                row.entry.code
              }}</a>
            }
            @case ('name') {
              <bdi>{{ row.entry | localName }}</bdi>
            }
            @case ('type') {
              {{ row.labelKey | transloco }}
            }
            @case ('gap') {
              {{ 'catalog.gaps.missing.' + row.gap | transloco }}
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'catalog.gaps.empty' | transloco" />
      </app-data-table>
    }
  `,
})
export class CatalogGapsPage {
  private readonly api = inject(CatalogApi);
  private readonly types = inject(DefinitionTypes);
  private readonly router = inject(Router);
  private readonly activated = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** Query parameter: the one kind of gap shown. It is still there on the way back from an entry. */
  readonly gap = input<string>();
  protected readonly above = [CATALOG_ABOVE];

  protected readonly reload = signal(0);
  protected readonly failed = signal(false);

  /** Null until they are loaded. */
  protected readonly gaps = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        this.api.gaps().pipe(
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

  /** The kinds of gap there are, in the API's order. */
  protected readonly kinds = computed(() => {
    const counts = new Map<string, number>();
    for (const { gap } of this.gaps() ?? []) counts.set(gap, (counts.get(gap) ?? 0) + 1);
    return [...counts].map(([gap, count]) => ({ gap, count }));
  });

  protected readonly rows = computed(() => {
    const gap = this.gap();
    return (this.gaps() ?? []).filter((g) => !gap || g.gap === gap).map((g) => this.row(g));
  });

  protected readonly columns = computed((): DataTableColumn[] => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '9rem' },
      { field: 'name', header: t('definitions.fields.name') },
      { field: 'type', header: t('catalog.gaps.type'), width: '12rem' },
      { field: 'gap', header: t('catalog.gaps.missingLabel') },
    ];
  });

  protected show(gap: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.activated,
      queryParams: { gap },
      replaceUrl: true,
    });
  }

  /** An entry can have several gaps, so its id does not tell its rows apart. */
  private row(g: CatalogGap) {
    const info = this.types.find(g.type);
    return {
      ...g,
      id: `${g.gap}:${g.entry.id}`,
      route: info?.route ?? `/catalog/${g.segment}`,
      labelKey: info?.labelKey ?? g.type,
    };
  }
}
