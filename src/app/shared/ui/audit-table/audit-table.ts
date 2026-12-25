import { AppDatePipe } from '../../pipes/app-date';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, of, switchMap, tap } from 'rxjs';
import { DataTable, DataTableColumn, PageQuery } from '../data-table/data-table';
import { EmptyState } from '../empty-state/empty-state';
import { LoadFailed } from '../load-failed/load-failed';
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

/** One changed value of an audit row, ready to show. With no value it came from, `to` says all there is. */
export interface AuditChange {
  label: string;
  from: string | null;
  to: string;
}

/** What an audit row is about, with the page that shows it (none for a record that is gone). */
export interface AuditSubject {
  text: string;
  link: unknown[] | null;
}

/** A record's change history (audit rows), newest first: when, who, what changed, from and to. */
@Component({
  selector: 'app-audit-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, DataTable, EmptyState, LoadFailed, MatIcon, RouterLink, TranslocoPipe],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else {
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
            @case ('subject') {
              @if (subject()?.(row); as s) {
                @if (s.link) {
                  <a [routerLink]="s.link">{{ s.text }}</a>
                } @else {
                  {{ s.text }}
                }
              } @else {
                —
              }
            }
            @case ('action') {
              {{ action(row) }}
            }
            @case ('changes') {
              <ul class="changes">
                @for (c of changes(row); track $index) {
                  <li>
                    <strong>{{ c.label }}</strong>
                    <span class="muted">
                      @if (c.from !== null) {
                        <bdi>{{ c.from }}</bdi>
                        <mat-icon svgIcon="arrow_forward" />
                      }
                      <bdi>{{ c.to }}</bdi>
                    </span>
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
    }
  `,
  styles: `
    .changes {
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 12px;
      line-height: 18px;
    }
    .changes mat-icon {
      inline-size: 16px;
      block-size: 16px;
      vertical-align: middle;
    }
    .changes mat-icon:dir(rtl) {
      transform: scaleX(-1);
    }
    .changes strong {
      margin-inline-end: 8px;
    }
  `,
})
export class AuditTable {
  private readonly transloco = inject(TranslocoService);
  private readonly types = inject(DefinitionTypes);

  /** Loads one page of history. */
  readonly load = input.required<(page: number, pageSize: number) => Observable<AuditPage>>();
  /** Reads a changed column in its record's own way: any number of values, or null to show it as it is. */
  readonly describe = input<(row: AuditEntry, column: string) => AuditChange[] | null>(() => null);
  /** Adds a column that names what each row is about, for a history of more than one record. */
  readonly subject = input<((row: AuditEntry) => AuditSubject | null) | null>(null);

  protected readonly failed = signal(false);
  protected readonly reload = signal(0);
  /** Another history starts at its first page. */
  protected readonly paging = linkedSignal<unknown, PageQuery>({
    source: this.load,
    computation: (_, before) => ({ page: 1, pageSize: before?.value.pageSize ?? 10 }),
  });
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
      ...(this.subject() ? [{ field: 'subject', header: t('audit.subject'), width: '14rem' }] : []),
      { field: 'action', header: t('audit.what'), width: '14rem' },
      { field: 'changes', header: t('audit.changes') },
    ];
  });

  private readonly request = computed(() => ({
    load: this.load(),
    paging: this.paging(),
    reload: this.reload(),
  }));

  protected readonly page = toSignal(
    toObservable(this.request).pipe(
      switchMap(({ load, paging }) =>
        load(paging.page, paging.pageSize).pipe(
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of<AuditPage>({ items: [], page: 1, pageSize: paging.pageSize, totalCount: 0 });
          }),
        ),
      ),
    ),
    { initialValue: { items: [], page: 1, pageSize: 10, totalCount: 0 } as AuditPage },
  );

  protected changes(row: AuditEntry): AuditChange[] {
    return this.changed(row).flatMap(
      (column) =>
        this.describe()(row, column) ?? [
          {
            label: this.label('fields', column),
            from: this.value(row, row.oldValues, column),
            to: this.value(row, row.newValues, column),
          },
        ],
    );
  }

  private changed(row: AuditEntry): string[] {
    const columns = row.changedColumns.length
      ? row.changedColumns
      : // A create or delete lists every column; leave out the ones that were empty.
        Object.entries(row.newValues ?? row.oldValues ?? {})
          .filter(([, v]) => v !== null && v !== undefined)
          .map(([k]) => k);
    return columns.filter((c) => !HIDDEN_COLUMNS.has(c));
  }

  /** What was done, in the record's own words where it has them (added to the standard set). */
  protected action(row: AuditEntry): string {
    return (
      this.text(`audit.entityActions.${row.entityName}.${row.action}`) ??
      `${this.transloco.translate(`audit.actions.${row.action}`)} · ${this.label('entities', row.entityName)}`
    );
  }

  /** A translated entity or field name, or the raw name when there is no translation for it. */
  private label(kind: 'entities' | 'fields', name: string): string {
    const text = this.text(`audit.${kind}.${name}`);
    if (text !== null) return text;
    // Definitions are audited under their type, e.g. `catalog.skill`.
    const type = kind === 'entities' ? this.types.find(name) : undefined;
    return type ? this.transloco.translate(type.labelKey) : name;
  }

  private text(key: string): string | null {
    this.lang();
    this.translations();
    const value = this.transloco.getTranslation(this.transloco.getActiveLang())[key];
    return typeof value === 'string' ? value : null;
  }

  /** A value in words where it has them (`audit.values.<entity>.<column>.<value>`), else as it is stored. */
  private value(row: AuditEntry, values: AuditEntry['newValues'], column: string): string {
    const v = values?.[column];
    const word = this.text(`audit.values.${row.entityName}.${column}.${v}`);
    if (word !== null) return word;
    const type = column === 'Type' && typeof v === 'string' ? this.types.find(v) : undefined;
    if (type) return this.transloco.translate(type.labelKey);
    return v === undefined || v === null
      ? '—'
      : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v);
  }
}
