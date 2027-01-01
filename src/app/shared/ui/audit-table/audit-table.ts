import { AppDatePipe, formatAppDate } from '../../pipes/app-date';
import { localName } from '../../pipes/local-name';
import {} from '../../i18n/list-text';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ApiError, EffectiveSettingsService, LanguageService } from '@core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, of, switchMap, tap } from 'rxjs';
import { DataTable, DataTableColumn, PageQuery } from '../data-table/data-table';
import { EmptyState } from '../empty-state/empty-state';
import { LoadFailed } from '../load-failed/load-failed';
import { translationChanges } from '../../i18n/translation-changes';
import { DefinitionTypes } from '../../definitions/definition-types';
import { AuditReferences, NameSource, RecordName } from './record-names';
import { TextLangDirective } from '../../directives/text-lang.directive';
import { listNames } from '../sentence/sentence';
import { Sentence } from '../sentence/sentence';

/**
 * Columns that nobody fills in: ids, normalized copies, stamps, keys of files, and who did something and when, which the
 * row says itself. `Entity.Column` hides a column of one entity only.
 */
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
  'NormalizedPhone',
  'AccessStamp',
  'LastSignInAt',
  'Version',
  'CreatedAt',
  'CreatedBy',
  'AddedAt',
  'AddedBy',
  'AssignedAt',
  'AssignedBy',
  'DeactivatedAt',
  'DeactivatedBy',
  'PermissionsUpdatedAt',
  'IsSystem',
  'SystemKey',
  'LogoKey',
  'PhotoKey',
  'ProfileImageKey',
  'UpdatedAt',
  'UpdatedBy',
  'OwnTextObjective.IepId',
  'OwnTextObjective.DecidedAt',
  'OwnTextObjective.DecidedBy',
  // Put together from the parts of the name.
  'Student.FullNameAr',
  'Student.FullNameEn',
  'Student.LeftAt',
  'Student.LastLeftAt',
  'Student.HasAttended',
]);

/** What the API writes in place of a value that the audit must not keep. */
const REDACTED = '***';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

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
  /** Somebody whom the reader may not know. Without it, a row that names nobody was made by the platform. */
  isActorHidden?: boolean;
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

/**
 * One changed value of an audit row, ready to show. With no value it came from, `to` says all there is. Several names in a value are those
 * of `listNames`, and a name in the label is `named`.
 */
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

/**
 * A record's change history (audit rows), newest first: when, who, what changed, from and to. After a failure it offers to try again. When
 * the API refuses it there is nothing, and `refused` tells the page to leave out its title, card or tab.
 */
@Component({
  selector: 'app-audit-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    DataTable,
    EmptyState,
    LoadFailed,
    MatIcon,
    RouterLink,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else if (!isRefused()) {
      <app-data-table
        [name]="'audit.history' | transloco"
        [columns]="columns()"
        [items]="page().items"
        [totalCount]="page().totalCount"
        [page]="paging().page"
        [pageSize]="paging().pageSize"
        [loading]="loading()"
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
                  <a [routerLink]="s.link"
                    ><bdi>{{ s.text }}</bdi></a
                  >
                } @else {
                  <bdi>{{ s.text }}</bdi>
                }
              } @else {
                —
              }
            }
            @case ('action') {
              {{ action(row) }}
            }
            @case ('changes') {
              @let changed = changes(row);
              @if (!changed.length && isUntold(row)) {
                <span class="muted">{{ 'audit.noDetails' | transloco }}</span>
              }
              <ul class="changes">
                @for (c of changed; track $index) {
                  <li>
                    <strong><app-sentence [text]="c.label" /></strong>
                    <span class="muted">
                      @if (c.from !== null) {
                        <app-sentence [names]="c.from" />
                        <mat-icon svgIcon="arrow_forward" />
                      }
                      <app-sentence [names]="c.to" />
                    </span>
                  </li>
                }
              </ul>
            }
            @default {
              {{
                row.isActorHidden ? ('audit.nameUnavailable' | transloco) : (row.userEmail ?? '—')
              }}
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
  private readonly language = inject(LanguageService);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly destroyRef = inject(DestroyRef);

  /** Loads one page of history. */
  readonly load = input.required<(page: number, pageSize: number) => Observable<AuditPage>>();
  /** Reads a changed column in its record's own way: any number of values, or null to show it as it is. */
  readonly describe = input<(row: AuditEntry, column: string) => AuditChange[] | null>(() => null);
  /** Where the names behind the ids come from, by column. Without one, an id only says that its name is not known here. */
  readonly references = input<AuditReferences>({});
  /** Adds a column that names what each row is about, for a history of more than one record. */
  readonly subject = input<((row: AuditEntry) => AuditSubject | null) | null>(null);

  /** The API does not give the history to this person, whatever they may do elsewhere. */
  readonly refused = output<void>();

  /** The names looked up so far: null for a record that is gone, `unknown` for a name that cannot be read. */
  private readonly names = signal<ReadonlyMap<string, RecordName | 'unknown' | null>>(new Map());

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly isRefused = signal(false);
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
      tap(() => this.loading.set(true)),
      switchMap(({ load, paging }) =>
        load(paging.page, paging.pageSize).pipe(
          tap(({ items }) => {
            this.failed.set(false);
            this.isRefused.set(false);
            this.lookUp(items);
          }),
          catchError(({ status }: ApiError) => {
            const isRefused = status === 403 || status === 404;
            this.failed.set(!isRefused);
            this.isRefused.set(isRefused);
            if (isRefused) this.refused.emit();
            return of<AuditPage>({ items: [], page: 1, pageSize: paging.pageSize, totalCount: 0 });
          }),
        ),
      ),
      tap(() => this.loading.set(false)),
    ),
    { initialValue: { items: [], page: 1, pageSize: 10, totalCount: 0 } as AuditPage },
  );

  protected changes(row: AuditEntry): AuditChange[] {
    return this.changed(row).flatMap(
      (column) => this.describe()(row, column) ?? [this.change(row, column)],
    );
  }

  private change(row: AuditEntry, column: string): AuditChange {
    const label = this.label('fields', column.replace('.', '_'));
    const [from, to] = [row.oldValues?.[column], row.newValues?.[column]];
    return from === REDACTED || to === REDACTED
      ? { label, from: null, to: this.transloco.translate('audit.notShown') }
      : { label, from: this.value(row, from, column), to: this.value(row, to, column) };
  }

  private changed(row: AuditEntry): string[] {
    const columns = row.changedColumns.length
      ? row.changedColumns
      : // A create or delete lists every column; leave out the ones that were empty.
        Object.entries(row.newValues ?? row.oldValues ?? {})
          .filter(([, v]) => !isEmpty(v) && v !== REDACTED)
          .map(([k]) => k);
    return columns.filter(
      (c) => !HIDDEN_COLUMNS.has(c) && !HIDDEN_COLUMNS.has(`${row.entityName}.${c}`),
    );
  }

  /** Whether a row without a line needs to say so: what was done tells it all in the record's own words. */
  protected isUntold(row: AuditEntry): boolean {
    return this.text(`audit.entityActions.${row.entityName}.${row.action}`) === null;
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

  /** A value in words (`audit.values.<entity>.<column>.<value>`), by name, or as a person would write it. */
  private value(row: AuditEntry, v: unknown, column: string): string {
    if (isEmpty(v)) return '—';
    const list = Array.isArray(v) ? v : (idsOf(v) ?? null);
    if (list) {
      return listNames(
        list.map((one) => this.value(row, one, column)),
        this.language.code(),
      );
    }
    const word = this.text(`audit.values.${row.entityName}.${column}.${v}`);
    if (word !== null) return word;
    if (this.references()[column] || (typeof v === 'string' && ID.test(v))) {
      return this.nameOf(String(v), column);
    }
    const type = column === 'Type' && typeof v === 'string' ? this.types.find(v) : undefined;
    if (type) return this.transloco.translate(type.labelKey);
    if (typeof v === 'boolean') {
      return this.transloco.translate(v ? 'definitions.yes' : 'definitions.no');
    }
    if (typeof v === 'string' && (DAY.test(v) || MOMENT.test(v))) {
      return formatAppDate(v, DAY.test(v) ? 'date' : 'datetime', {
        timeZone: this.settings.timeZone(),
        dateFormat: this.settings.dateFormat(),
        calendar: this.settings.calendar(),
      });
    }
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }

  private nameOf(id: string, column: string): string {
    if (!this.references()[column]) return this.transloco.translate('audit.nameUnavailable');
    const name = this.names().get(id);
    if (name === undefined) return '…';
    if (name === null) return this.transloco.translate('audit.gone');
    if (name === 'unknown') return this.transloco.translate('audit.nameUnavailable');
    return 'labelKey' in name
      ? this.transloco.translate(name.labelKey)
      : localName(this.language.code(), name.nameAr, name.nameEn);
  }

  /** Asks each source once for all the ids of these rows whose names are not known yet. */
  private lookUp(rows: readonly AuditEntry[]): void {
    const wanted = new Map<NameSource, Set<string>>();
    for (const [column, source] of Object.entries(this.references())) {
      for (const row of rows) {
        // Told in the record's own way.
        if (this.describe()(row, column)) continue;
        for (const value of [row.oldValues?.[column], row.newValues?.[column]]) {
          if (isEmpty(value)) continue;
          for (const id of [value].flat().flatMap((v) => idsOf(v) ?? [String(v)])) {
            if ((this.names().get(id) ?? 'unknown') !== 'unknown') continue;
            wanted.set(source, (wanted.get(source) ?? new Set()).add(id));
          }
        }
      }
    }
    for (const [source, ids] of wanted) {
      source([...ids])
        .pipe(
          catchError(() => of(new Map<string, RecordName | null>())),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((found) =>
          this.names.update((known) => {
            const names = new Map(known);
            for (const id of ids) names.set(id, found.has(id) ? found.get(id)! : 'unknown');
            return names;
          }),
        );
    }
  }
}

/** The API keeps some lists of ids as a JSON text. */
function idsOf(value: unknown): string[] | null {
  if (typeof value !== 'string' || !value.startsWith('[')) return null;
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list) && list.every((id) => typeof id === 'string' && ID.test(id))
      ? list
      : null;
  } catch {
    return null;
  }
}

function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    value === '[]' ||
    value === '{}' ||
    (Array.isArray(value) && !value.length)
  );
}
