import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { EffectiveSettingsService, LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';
import { DefinitionApis } from '../../definitions/definition.api';
import {
  DefinitionField,
  DefinitionScreenConfig,
  nameKeys,
} from '../../definitions/definition-config';
import { DefinitionSummary } from '../../definitions/definition.models';
import { DefinitionTypes } from '../../definitions/definition-types';
import { formatAppDate } from '../../pipes/app-date';
import { localName } from '../../pipes/local-name';
import { AuditChange, AuditEntry, AuditSubject, AuditTable } from '../audit-table/audit-table';
import { formatAttribute } from './definition-list-page';

/** The audited records that belong to a definition and carry its id. */
const DEFINITION = 'ReferenceDefinition';
const ENTITIES = new Set([DEFINITION, 'StandardSetEntry', 'DefaultTemplate']);

/** Who and when are the row's own columns, and the definition is its subject. */
const REPEATED = new Set([
  'CreatedAt',
  'CreatedBy',
  'ReviewedBy',
  'DefinitionId',
  'AddedAt',
  'AddedBy',
  'AgeRangeId',
  'MarkedAt',
  'MarkedBy',
]);

/** What the default mark of an Age range names. */
const TEMPLATE = 'catalog.iep_template';

/** Keeps a lookup's address well under the length a server accepts. */
const IDS_PER_REQUEST = 100;

type Values = Record<string, unknown>;

interface Named {
  code: string;
  nameAr: string;
  nameEn: string;
}

/**
 * Turns the audit rows of definitions into words: the names behind their ids, and one line per changed attribute
 * and link set, labelled by the type's config. Provided by each component that shows a history.
 */
@Injectable()
export class DefinitionHistoryReader {
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly settings = inject(EffectiveSettingsService);

  private configs: readonly DefinitionScreenConfig[] = [];
  /** The definitions looked up so far, by id; null when there is none. */
  private readonly known = signal<ReadonlyMap<string, DefinitionSummary | null>>(new Map());

  /** Looks up what the rows are about (one of the configs' types), then what their values point at. */
  read(rows: readonly AuditEntry[], configs: readonly DefinitionScreenConfig[]): void {
    this.configs = configs;
    const own = rows.filter((r) => ENTITIES.has(r.entityName) && r.entityId);
    const subjects = new Ids();
    if (configs.length > 1) {
      for (const row of own) {
        // Only a created or deleted definition says its type.
        const type = (row.newValues ?? row.oldValues)?.['Type'];
        for (const config of configs) {
          if (typeof type !== 'string' || type === config.type) {
            subjects.add(config.type, row.entityId);
          }
        }
      }
    }
    this.lookup(subjects).subscribe(() => {
      const values = new Ids();
      for (const row of own) {
        const config = this.configOf(row);
        if (config) collectIds(row, config, values);
      }
      this.lookup(values).subscribe();
    });
  }

  readonly subject = (row: AuditEntry): AuditSubject | null => {
    if (!ENTITIES.has(row.entityName) || !row.entityId) return null;
    const found = this.known().get(row.entityId);
    if (found) {
      return { text: this.name(found), link: [this.types.get(found.type).route, found.id] };
    }
    const values = row.newValues ?? row.oldValues ?? {};
    const { NameAr, NameEn } = values;
    return typeof NameAr === 'string' && typeof NameEn === 'string'
      ? { text: localName(this.language.code(), NameAr, NameEn), link: null }
      : null;
  };

  readonly describe = (row: AuditEntry, column: string): AuditChange[] | null => {
    if (!ENTITIES.has(row.entityName)) return null;
    if (REPEATED.has(column)) return [];
    const from = row.oldValues?.[column];
    const to = row.newValues?.[column];
    const change = (labelKey: string, text: (value: unknown) => string): AuditChange => ({
      label: this.t(labelKey),
      from: isEmpty(from) ? '—' : text(from),
      to: isEmpty(to) ? '—' : text(to),
    });
    const config = this.configOf(row);
    switch (column) {
      case 'Status':
        return [
          change('audit.fields.Status', (v) =>
            this.t(v === 0 ? 'status.active' : 'status.inactive'),
          ),
        ];
      case 'ReviewedAt':
        return [change('audit.fields.ReviewedAt', (v) => this.date(v as string))];
      case 'NameAr':
        return config?.nameKeys ? [change(nameKeys(config).ar, String)] : null;
      case 'NameEn':
        return config?.nameKeys ? [change(nameKeys(config).en, String)] : null;
      case 'ParentId':
        return [
          change(config?.parent?.labelKey ?? 'audit.fields.ParentId', (v) =>
            this.nameOf(v as string),
          ),
        ];
      case 'TemplateId':
        return [change('audit.fields.TemplateId', (v) => this.nameOf(v as string))];
      case 'Attributes':
      case 'Links':
        return config ? this.parts(parse(from), parse(to), config) : null;
      default:
        return null;
    }
  };

  /** One line per attribute or link set that differs. */
  private parts(from: Values, to: Values, config: DefinitionScreenConfig): AuditChange[] {
    const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])];
    return keys
      .filter((key) => !sameJson(from[key], to[key]))
      .map((key) => {
        const field = config.fields.find((f) => f.key === key);
        const texts = [from[key], to[key]].map((v) => this.valueText(field, v));
        // A change the texts do not show (a level's "meets mastery") must not look like none.
        const [before, after] =
          texts[0] === texts[1]
            ? [from[key], to[key]].map((v) => JSON.stringify(v ?? null))
            : texts;
        return { label: field ? this.t(field.labelKey) : key, from: before, to: after };
      });
  }

  private valueText(field: DefinitionField | undefined, value: unknown): string {
    if (isEmpty(value)) return '—';
    if (field?.format) return field.format(value, (key) => this.t(key));
    switch (field?.kind) {
      case 'links':
        return (value as string[]).map((id) => this.nameOf(id)).join('، ');
      case 'reference':
        return this.nameOf(value as string);
      case 'custom':
      case undefined:
        return isNamedList(value)
          ? value.map((v) => `${v.code} · ${this.name(v)}`).join('، ')
          : typeof value === 'object'
            ? JSON.stringify(value)
            : String(value);
      default:
        return formatAttribute(field!, value, (key) => this.t(key), this.language.code());
    }
  }

  private configOf(row: AuditEntry): DefinitionScreenConfig | undefined {
    if (this.configs.length === 1) return this.configs[0];
    const type =
      this.known().get(row.entityId ?? '')?.type ?? (row.newValues ?? row.oldValues)?.['Type'];
    return this.configs.find((c) => c.type === type);
  }

  private nameOf(id: string): string {
    const found = this.known().get(id);
    // Still being looked up, or gone: then its id is all there is to show.
    return found ? this.name(found) : found === null ? id : '…';
  }

  private name(d: Named): string {
    return localName(this.language.code(), d.nameAr, d.nameEn);
  }

  private t(key: string): string {
    return this.transloco.translate(key);
  }

  private date(value: string): string {
    return formatAppDate(value, 'datetime', {
      timeZone: this.settings.timeZone(),
      dateFormat: this.settings.dateFormat(),
      calendar: this.settings.calendar(),
    });
  }

  private lookup(ids: Ids): Observable<unknown> {
    const known = this.known();
    const asked = new Set<string>();
    const requests: Observable<DefinitionSummary[]>[] = [];
    for (const [type, all] of ids.byType) {
      const missing = [...all].filter((id) => !known.get(id));
      if (!this.types.find(type)) continue;
      missing.forEach((id) => asked.add(id));
      for (let i = 0; i < missing.length; i += IDS_PER_REQUEST) {
        requests.push(
          this.apis
            .for(type)
            .lookup({ ids: missing.slice(i, i + IDS_PER_REQUEST) })
            .pipe(catchError(() => of<DefinitionSummary[]>([]))),
        );
      }
    }
    if (!requests.length) return of(null);
    return forkJoin(requests).pipe(
      map((lists) => new Map(lists.flat().map((d) => [d.id, d] as const))),
      tap((found) =>
        this.known.update(
          (m) => new Map([...m, ...[...asked].map((id) => [id, found.get(id) ?? null] as const)]),
        ),
      ),
    );
  }
}

/** The history of one definition of any type. */
@Component({
  selector: 'app-definition-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuditTable],
  providers: [DefinitionHistoryReader],
  template: `<app-audit-table [load]="load()" [describe]="reader.describe" />`,
})
export class DefinitionHistory {
  private readonly apis = inject(DefinitionApis);
  protected readonly reader = inject(DefinitionHistoryReader);

  readonly config = input.required<DefinitionScreenConfig>();
  readonly id = input.required<string>();
  /** Reads the history again whenever this changes. */
  readonly version = input(0);

  protected readonly load = computed(() => {
    this.version();
    const config = this.config();
    const id = this.id();
    return (page: number, pageSize: number) =>
      this.apis
        .for(config.type)
        .history(id, page, pageSize)
        .pipe(tap(({ items }) => this.reader.read(items, [config])));
  });
}

/** Ids to look up, by the type they may be of. */
class Ids {
  readonly byType = new Map<string, Set<string>>();

  add(type: string, id: unknown): void {
    if (typeof id !== 'string') return;
    const ids = this.byType.get(type) ?? new Set<string>();
    this.byType.set(type, ids.add(id));
  }
}

/** The ids in a row's old and new values, by the type the config says they are of. */
function collectIds(row: AuditEntry, config: DefinitionScreenConfig, ids: Ids): void {
  for (const values of [row.oldValues, row.newValues]) {
    config.parent?.types.forEach((type) => ids.add(type, values?.['ParentId']));
    ids.add(TEMPLATE, values?.['TemplateId']);
    const attributes = parse(values?.['Attributes']);
    const links = parse(values?.['Links']);
    for (const f of config.fields) {
      if (f.kind === 'reference') ids.add(f.targetType!, attributes[f.key]);
      if (f.kind === 'links') {
        ((links[f.key] ?? []) as unknown[]).forEach((id) => ids.add(f.targetType!, id));
      }
    }
  }
}

/** The API stores attributes and links as JSON texts. */
function parse(value: unknown): Values {
  try {
    return typeof value === 'string' ? (JSON.parse(value) as Values) : ((value ?? {}) as Values);
  } catch {
    return {};
  }
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || (Array.isArray(value) && !value.length);
}

/** A list kept inside an entry whose items have a code and names (sub-types, scale levels). */
function isNamedList(value: unknown): value is Named[] {
  return Array.isArray(value) && value.every((v) => v?.code && v.nameAr && v.nameEn);
}

/** By value: the stored text may order an object's keys differently. */
function sameJson(a: unknown, b: unknown): boolean {
  const text = (value: unknown) =>
    JSON.stringify(value, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)))
        : v,
    );
  return (isEmpty(a) && isEmpty(b)) || text(a) === text(b);
}
