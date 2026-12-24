import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { APP_CONFIG } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { tap } from 'rxjs';
import { toParams } from '../../definitions/definition.api';
import { DefinitionScreenConfig } from '../../definitions/definition-config';
import { AuditPage, AuditTable } from '../audit-table/audit-table';
import { PageHeader } from '../page-header/page-header';
import { DefinitionHistoryReader } from './definition-history';

/** A module's change history: every audited change in its schema, newest first (v2:AC-030). */
@Component({
  selector: 'app-module-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, AuditTable, TranslocoPipe],
  providers: [DefinitionHistoryReader],
  template: `
    <app-page-header
      [title]="'definitions.history.title' | transloco"
      [subtitle]="'definitions.history.subtitle' | transloco"
    />
    <app-audit-table
      [load]="load"
      [describe]="reader.describe"
      [subject]="configs().length ? reader.subject : null"
    />
  `,
})
export class ModuleHistory {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  protected readonly reader = inject(DefinitionHistoryReader);

  /** The module's schema, from the route data. */
  readonly module = input.required<string>();
  /** From the route data: the module's definition types, to name and link the entry of each change. */
  readonly configs = input([], {
    transform: (configs: readonly DefinitionScreenConfig[] | undefined) => configs ?? [],
  });

  protected readonly load = (page: number, pageSize: number) =>
    this.http
      .get<AuditPage>(`${this.root}/audit`, {
        params: toParams({ module: this.module(), page, pageSize }),
      })
      .pipe(tap(({ items }) => this.reader.read(items, this.configs())));
}
