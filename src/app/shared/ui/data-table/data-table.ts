import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  contentChild,
  input,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';

export interface DataTableColumn {
  field: string;
  /** Already translated header text. */
  header: string;
  sortable?: boolean;
  /** CSS width, e.g. '12rem'. */
  width?: string;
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
 */
@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TableModule, NgTemplateOutlet],
  template: `
    <p-table
      [value]="$any(items())"
      [columns]="columns()"
      [lazy]="true"
      [paginator]="true"
      [rows]="pageSize()"
      [first]="(page() - 1) * pageSize()"
      [totalRecords]="totalCount()"
      [loading]="loading()"
      [rowsPerPageOptions]="[10, 20, 50, 100]"
      [showCurrentPageReport]="true"
      [currentPageReportTemplate]="pageReport()"
      [dataKey]="dataKey()"
      size="small"
      [tableStyle]="{ 'min-inline-size': '40rem' }"
      (onLazyLoad)="onLazyLoad($event)"
    >
      <ng-template #header let-columns>
        <tr>
          @for (col of columns; track col.field) {
            @if (col.sortable) {
              <th [pSortableColumn]="col.field" [style.inline-size]="col.width">
                {{ col.header }} <p-sort-icon [field]="col.field" />
              </th>
            } @else {
              <th [style.inline-size]="col.width">{{ col.header }}</th>
            }
          }
        </tr>
      </ng-template>
      <ng-template #body let-row let-columns="columns">
        <tr>
          @for (col of columns; track col.field) {
            <td>
              @if (cell(); as tpl) {
                <ng-container *ngTemplateOutlet="tpl; context: { $implicit: row, column: col }" />
              } @else {
                {{ row[col.field] }}
              }
            </td>
          }
        </tr>
      </ng-template>
      <ng-template #emptymessage let-columns>
        <tr>
          <td [attr.colspan]="columns.length">
            <ng-content select="[empty]" />
          </td>
        </tr>
      </ng-template>
    </p-table>
  `,
})
export class DataTable<T> {
  readonly columns = input.required<DataTableColumn[]>();
  readonly items = input.required<readonly T[]>();
  readonly totalCount = input(0);
  readonly page = input(1);
  readonly pageSize = input(20);
  readonly loading = input(false);
  readonly dataKey = input('id');
  /** Translated "{first} to {last} of {totalRecords}" style template. */
  readonly pageReport = input('{first} – {last} / {totalRecords}');

  readonly pageChange = output<PageQuery>();

  protected readonly cell = contentChild<TemplateRef<unknown>>('cell');

  protected onLazyLoad(event: TableLazyLoadEvent): void {
    this.pageChange.emit(toPageQuery(event, this.pageSize()));
  }
}

/** Maps PrimeNG's lazy-load event to the API's paging parameters. */
export function toPageQuery(event: TableLazyLoadEvent, fallbackPageSize: number): PageQuery {
  const pageSize = event.rows ?? fallbackPageSize;
  const page = Math.floor((event.first ?? 0) / pageSize) + 1;
  const field = typeof event.sortField === 'string' ? event.sortField : undefined;
  const sort = field ? (event.sortOrder === -1 ? `-${field}` : field) : undefined;
  return { page, pageSize, sort };
}
