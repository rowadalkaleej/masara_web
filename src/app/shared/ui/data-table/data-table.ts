import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  contentChild,
  input,
  output,
} from '@angular/core';
import { LoadFailed } from '../load-failed/load-failed';
import { Skeleton } from '../skeleton/skeleton';
import { NgTemplateOutlet } from '@angular/common';
import { MatPaginator, MatPaginatorIntl, PageEvent } from '@angular/material/paginator';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSort, MatSortHeader, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataTablePaginatorIntl } from './paginator-intl';
import { TextLangDirective } from '../../directives/text-lang.directive';

export interface DataTableColumn {
  field: string;
  /** Already translated header text. */
  header: string;
  sortable?: boolean;
  /** CSS width, e.g. '12rem'. */
  width?: string;
  /** The width a column of names keeps when the others are wide. */
  minWidth?: string;
  /** Short words of a fixed list stay on one line. Below 640 px, where a row is a card, they may break. */
  noWrap?: boolean;
  /** Counts, amounts and scores: the header and cells align to the end (design rules §3). */
  numeric?: boolean;
  /** The title of the card that a row is on a phone. Without it, that is the first column. */
  isTitle?: boolean;
}

/** A server-side page request, in the API's terms (1-based page, `-field` for descending). */
export interface PageQuery {
  page: number;
  pageSize: number;
  sort?: string;
}

/**
 * Server-paged, server-sorted table in the prototype's compact zebra style. The parent owns the data:
 * it reacts to `pageChange` by calling the API and passes back `items` and `totalCount`. Custom cells:
 * `<ng-template #cell let-row let-column="column">…</ng-template>`; without it the field's value is shown.
 * Empty state: project an element with the `empty` attribute. The first load shows a skeleton, a later one a progress bar over the rows.
 * After a failure (`failed`) the table says so and emits `retry`. What gives `loading`, `failed` and the rows is a `Loaded.paged`.
 *
 * Below 640 px a row is a card: its title, then each column with its header as a label, then the buttons of the column
 * `actions`. The elements stay those of a table, with the roles written out, because a browser takes them away from a table
 * that is not drawn as one.
 */
@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatTableModule,
    MatSort,
    MatSortHeader,
    MatPaginator,
    MatProgressBar,
    NgTemplateOutlet,
    LoadFailed,
    Skeleton,
    TranslocoPipe,
    TextLangDirective,
  ],
  providers: [{ provide: MatPaginatorIntl, useClass: DataTablePaginatorIntl }],
  template: `
    <div class="wrap">
      @if (loading() && items().length) {
        <mat-progress-bar
          class="loading"
          mode="indeterminate"
          [attr.aria-label]="'common.loading' | transloco"
        />
      }
      @if (failed()) {
        <app-load-failed (retry)="retry.emit()" />
      } @else {
        <div class="scroll">
          <table
            mat-table
            role="table"
            [attr.aria-label]="name()"
            [dataSource]="$any(items())"
            [trackBy]="trackBy"
            matSort
            [matSortActive]="sortField()"
            [matSortDirection]="sortDirection()"
            (matSortChange)="onSort($event)"
          >
            @for (col of columns(); track col.field) {
              <ng-container [matColumnDef]="col.field">
                @if (col.sortable) {
                  <th
                    mat-header-cell
                    *matHeaderCellDef
                    mat-sort-header
                    [sortActionDescription]="'table.sort' | transloco"
                    [style.inline-size]="col.width"
                    [style.min-inline-size]="col.minWidth"
                    [class.num]="col.numeric"
                  >
                    {{ col.header }}
                  </th>
                } @else {
                  <th
                    mat-header-cell
                    *matHeaderCellDef
                    [style.inline-size]="col.width"
                    [style.min-inline-size]="col.minWidth"
                    [class.num]="col.numeric"
                  >
                    {{ col.header }}
                  </th>
                }
                <td
                  mat-cell
                  *matCellDef="let row"
                  role="cell"
                  [class.num]="col.numeric"
                  [class.no-wrap]="col.noWrap"
                  [class.title]="col.field === titleField()"
                  [class.actions]="col.field === 'actions'"
                  [attr.data-label]="col.header"
                >
                  <div class="value">
                    @if (cell(); as tpl) {
                      <ng-container
                        *ngTemplateOutlet="tpl; context: { $implicit: row, column: col }"
                      />
                    } @else {
                      <bdi>{{ row[col.field] }}</bdi>
                    }
                  </div>
                </td>
              </ng-container>
            }
            <tr
              mat-header-row
              *matHeaderRowDef="fields()"
              [class.sorts]="isSortable()"
              [attr.data-label]="'table.sortBy' | transloco"
            ></tr>
            <tr mat-row *matRowDef="let row; columns: fields()"></tr>
            <tr class="mat-row" *matNoDataRow>
              <td class="empty" [attr.colspan]="fields().length">
                @if (loading()) {
                  <app-skeleton kind="list" />
                } @else {
                  <ng-content select="[empty]" />
                }
              </td>
            </tr>
          </table>
        </div>
        @if (paginated()) {
          <mat-paginator
            [length]="totalCount()"
            [pageIndex]="page() - 1"
            [pageSize]="pageSize()"
            [pageSizeOptions]="[10, 20, 50, 100]"
            [showFirstLastButtons]="true"
            (page)="onPage($event)"
          />
        }
      }
    </div>
  `,
  styles: `
    .wrap {
      position: relative;
      background: var(--color-surface);
      /* A card that already draws the frame (home page) turns these off. */
      border: var(--data-table-border, 1px solid var(--color-border));
      border-radius: var(--data-table-radius, var(--radius-md));
      overflow: hidden;
    }
    .loading {
      position: absolute;
      inset-inline: 0;
      inset-block-start: 0;
      z-index: 1;
    }
    app-load-failed {
      display: block;
      padding: 16px;
    }
    .scroll {
      overflow-x: auto;
    }
    table {
      inline-size: 100%;
      min-inline-size: 40rem;
    }
    .empty {
      padding: 0;
    }
    .value {
      display: contents;
    }
    .no-wrap {
      white-space: nowrap;
    }
    mat-paginator {
      border-block-start: 1px solid var(--color-border);
      padding-block: 4px;
    }

    @media (max-width: 639.98px) {
      table {
        min-inline-size: 0;
      }
      table,
      :host ::ng-deep :is(thead, tbody),
      .mat-mdc-row,
      .mat-row,
      .empty {
        display: block;
      }
      .mat-mdc-row {
        block-size: auto;
        padding: 12px 16px;
      }
      .mat-mdc-row:not(:last-of-type) {
        border-block-end: 1px solid var(--color-border);
      }
      .mat-mdc-cell:not(.empty) {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
        gap: 12px;
        block-size: auto;
        padding: 4px 0;
        border: 0;
        text-align: start;
        overflow-wrap: anywhere;
        white-space: normal;
      }
      /* The column header says the same to a screen reader. */
      .mat-mdc-cell:not(.empty)::before {
        content: attr(data-label);
        content: attr(data-label) / '';
        font-size: 13px;
        font-weight: 500;
        color: var(--color-text-secondary);
      }
      .value {
        display: block;
        min-inline-size: 0;
      }
      .mat-mdc-cell:is(.title, .actions) {
        display: block;
      }
      .title {
        font-weight: 700;
      }
      .mat-mdc-cell:is(.title, .actions)::before {
        content: none;
      }
      .mat-mdc-cell.actions {
        text-align: end;
      }
      .mat-mdc-cell.actions:not(:has(a, button)) {
        display: none;
      }

      /* Of the headers, only those that sort are of use to the eye. */
      .mat-mdc-header-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        column-gap: 16px;
        block-size: auto;
        line-height: 20px;
        color: #fff;
        font-size: 13px;
      }
      .sorts {
        padding-inline: 16px;
      }
      .sorts::before {
        content: attr(data-label);
      }
      .mat-mdc-header-cell {
        inline-size: auto !important;
        min-inline-size: 0 !important;
        padding: 12px 0;
        border: 0;
      }
      .mat-mdc-header-cell:not(.mat-sort-header) {
        position: absolute;
        inline-size: 1px !important;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  `,
})
export class DataTable<T> {
  /** What the list holds, already translated: the title above it where there is one. It is not shown. */
  readonly name = input.required<string>();
  readonly columns = input.required<DataTableColumn[]>();
  readonly items = input.required<readonly T[]>();
  readonly totalCount = input(0);
  readonly page = input(1);
  readonly pageSize = input(20);
  /** Current sort in API syntax (`field` or `-field`), so the header arrow matches the query. */
  readonly sort = input<string | undefined>(undefined);
  readonly loading = input(false);
  /** The list could not be read: that stands in place of the rows, never the empty state, with a button that asks for a `retry`. */
  readonly failed = input(false);
  /** False for a complete list that needs no paginator. */
  readonly paginated = input(true);
  readonly dataKey = input('id');

  readonly pageChange = output<PageQuery>();
  readonly retry = output<void>();

  protected readonly cell = contentChild<TemplateRef<unknown>>('cell');
  protected readonly isSortable = computed(() => this.columns().some((c) => c.sortable));
  protected readonly titleField = computed(
    () => (this.columns().find((c) => c.isTitle) ?? this.columns()[0])?.field,
  );
  protected readonly fields = computed(() => this.columns().map((c) => c.field));
  protected readonly sortField = computed(() => this.sort()?.replace(/^-/, '') ?? '');
  protected readonly sortDirection = computed(() =>
    this.sort() ? (this.sort()!.startsWith('-') ? 'desc' : 'asc') : '',
  );

  protected readonly trackBy = (index: number, row: T) =>
    (row as Record<string, unknown>)[this.dataKey()] ?? index;

  protected onPage(event: PageEvent): void {
    this.pageChange.emit(toPageQuery({ ...event, sort: this.sort() }));
  }

  protected onSort(sort: Sort): void {
    // A new sort starts again from the first page.
    this.pageChange.emit(
      toPageQuery({ pageIndex: 0, pageSize: this.pageSize(), sort: toApiSort(sort) }),
    );
  }
}

/** Maps the paginator's 0-based page index to the API's 1-based page. */
export function toPageQuery(event: {
  pageIndex: number;
  pageSize: number;
  sort?: string;
}): PageQuery {
  return { page: event.pageIndex + 1, pageSize: event.pageSize, sort: event.sort };
}

/** Maps Material's sort state to the API sort syntax: `field`, `-field`, or none. */
export function toApiSort(sort: Sort): string | undefined {
  if (!sort.active || !sort.direction) return undefined;
  return sort.direction === 'desc' ? `-${sort.active}` : sort.active;
}
