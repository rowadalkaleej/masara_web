import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { APP_CONFIG } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { toParams } from '../../definitions/definition.api';
import { AuditPage, AuditTable } from '../audit-table/audit-table';
import { PageHeader } from '../page-header/page-header';

/** A module's change history: every audited change in its schema, newest first (v2:AC-030). */
@Component({
  selector: 'app-module-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, AuditTable, TranslocoPipe],
  template: `
    <app-page-header
      [title]="'definitions.history.title' | transloco"
      [subtitle]="'definitions.history.subtitle' | transloco"
    />
    <app-audit-table [load]="load" />
  `,
})
export class ModuleHistory {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;

  /** The module's schema, from the route data. */
  readonly module = input.required<string>();

  protected readonly load = (page: number, pageSize: number) =>
    this.http.get<AuditPage>(`${this.root}/audit`, {
      params: toParams({ module: this.module(), page, pageSize }),
    });
}
