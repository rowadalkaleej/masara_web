import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, combineLatest, of, switchMap } from 'rxjs';
import { DataTable, DataTableColumn, EmptyState, PageQuery, translationChanges } from '@shared';
import { AuditEntry, Page } from '../data-access/models';

/** A record's change history (audit rows), newest first: when, who, what changed, from and to. */
@Component({
  selector: 'app-audit-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, EmptyState, TranslocoPipe, DatePipe],
  template: `
    <app-data-table
      [columns]="columns()"
      [items]="page().items"
      [totalCount]="page().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('timestamp') {
            <span dir="ltr">{{ row.timestamp | date: 'yyyy-MM-dd HH:mm' }}</span>
          }
          @case ('action') {
            {{ 'identity.audit.actions.' + row.action | transloco }} · {{ row.entityName }}
          }
          @case ('changes') {
            <ul class="changes">
              @for (column of changed(row); track column) {
                <li>
                  <strong>{{ column }}</strong>
                  <span class="muted" dir="ltr"
                    >{{ value(row.oldValues, column) }} → {{ value(row.newValues, column) }}</span
                  >
                </li>
              }
            </ul>
          }
          @default {
            {{ row.userEmail ?? '—' }}
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'identity.audit.empty' | transloco" />
    </app-data-table>
  `,
  styles: `
    .changes {
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 12.5px;
    }
    .changes strong {
      margin-inline-end: 6px;
    }
  `,
})
export class AuditTable {
  private readonly transloco = inject(TranslocoService);

  /** Loads one page of history. */
  readonly load =
    input.required<(page: number, pageSize: number) => Observable<Page<AuditEntry>>>();

  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 10 });
  private readonly translations = translationChanges();

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'timestamp', header: t('identity.audit.when'), width: '10rem' },
      { field: 'user', header: t('identity.audit.who'), width: '14rem' },
      { field: 'action', header: t('identity.audit.what'), width: '14rem' },
      { field: 'changes', header: t('identity.audit.changes') },
    ];
  });

  protected readonly page = toSignal(
    combineLatest([toObservable(this.load), toObservable(this.paging)]).pipe(
      switchMap(([load, paging]) =>
        load(paging.page, paging.pageSize).pipe(
          catchError(() =>
            of<Page<AuditEntry>>({ items: [], page: 1, pageSize: paging.pageSize, totalCount: 0 }),
          ),
        ),
      ),
    ),
    { initialValue: { items: [], page: 1, pageSize: 10, totalCount: 0 } as Page<AuditEntry> },
  );

  protected changed(row: AuditEntry): string[] {
    if (row.changedColumns.length) {
      return row.changedColumns;
    }
    return Object.keys(row.newValues ?? row.oldValues ?? {});
  }

  protected value(values: Record<string, unknown> | null, column: string): string {
    const v = values?.[column];
    return v === undefined || v === null
      ? '—'
      : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v);
  }
}
