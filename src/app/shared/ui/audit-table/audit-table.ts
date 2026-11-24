import { AppDatePipe } from '../../pipes/app-date';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, combineLatest, of, switchMap } from 'rxjs';
import { DataTable, DataTableColumn, PageQuery } from '../data-table/data-table';
import { EmptyState } from '../empty-state/empty-state';
import { translationChanges } from '../../i18n/translation-changes';
import { DefinitionTypes } from '../../definitions/definition-types';

/** Bookkeeping columns that mean nothing to a reader (ids, normalized copies, stamps). */
const HIDDEN_COLUMNS = new Set([
  'Id',
  'CompanyId',
  'ConcurrencyStamp',
  'SecurityStamp',
  'PasswordHash',
  'NormalizedEmail',
  'NormalizedUserName',
  'NormalizedName',
  'UserName',
  'EmailConfirmed',
  'PhoneNumberConfirmed',
  'TwoFactorEnabled',
  'LockoutEnabled',
]);

/** One row of `shared.audit_logs` as the API returns it. */
export interface AuditEntry {
  id: string;
  timestamp: string;
  action: 'Create' | 'Update' | 'Delete' | string;
  entityName: string;
  entityId: string | null;
  module: string | null;
  userId: string | null;
  userEmail: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  changedColumns: string[];
}

/** A page of audit rows. */
export interface AuditPage {
  items: AuditEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/** A record's change history (audit rows), newest first: when, who, what changed, from and to. */
@Component({
  selector: 'app-audit-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, DataTable, EmptyState, TranslocoPipe],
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
            <span dir="ltr">{{ row.timestamp | appDate: 'datetime' }}</span>
          }
          @case ('action') {
            {{ 'audit.actions.' + row.action | transloco }} ·
            {{ label('entities', row.entityName) }}
          }
          @case ('changes') {
            <ul class="changes">
              @for (column of changed(row); track column) {
                <li>
                  <strong>{{ label('fields', column) }}</strong>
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
      <app-empty-state empty [title]="'audit.empty' | transloco" />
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
  private readonly types = inject(DefinitionTypes);

  /** Loads one page of history. */
  readonly load = input.required<(page: number, pageSize: number) => Observable<AuditPage>>();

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
      { field: 'timestamp', header: t('audit.when'), width: '10rem' },
      { field: 'user', header: t('audit.who'), width: '14rem' },
      { field: 'action', header: t('audit.what'), width: '14rem' },
      { field: 'changes', header: t('audit.changes') },
    ];
  });

  protected readonly page = toSignal(
    combineLatest([toObservable(this.load), toObservable(this.paging)]).pipe(
      switchMap(([load, paging]) =>
        load(paging.page, paging.pageSize).pipe(
          catchError(() =>
            of<AuditPage>({ items: [], page: 1, pageSize: paging.pageSize, totalCount: 0 }),
          ),
        ),
      ),
    ),
    { initialValue: { items: [], page: 1, pageSize: 10, totalCount: 0 } as AuditPage },
  );

  protected changed(row: AuditEntry): string[] {
    const columns = row.changedColumns.length
      ? row.changedColumns
      : // A create or delete lists every column; leave out the ones that were empty.
        Object.entries(row.newValues ?? row.oldValues ?? {})
          .filter(([, v]) => v !== null && v !== undefined)
          .map(([k]) => k);
    return columns.filter((c) => !HIDDEN_COLUMNS.has(c));
  }

  /** A translated entity or field name, or the raw name when there is no translation for it. */
  protected label(kind: 'entities' | 'fields', name: string): string {
    this.lang();
    this.translations();
    const key = `audit.${kind}.${name}`;
    const value = this.transloco.getTranslation(this.transloco.getActiveLang())[key];
    if (typeof value === 'string') return value;
    // Definitions are audited under their type, e.g. `catalog.skill`.
    const type = kind === 'entities' ? this.types.find(name) : undefined;
    return type ? this.transloco.translate(type.labelKey) : name;
  }

  protected value(values: Record<string, unknown> | null, column: string): string {
    const v = values?.[column];
    const type = column === 'Type' && typeof v === 'string' ? this.types.find(v) : undefined;
    if (type) return this.transloco.translate(type.labelKey);
    return v === undefined || v === null
      ? '—'
      : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v);
  }
}
