import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  input,
  runInInjectionContext,
} from '@angular/core';
import { Router } from '@angular/router';
import { APP_CONFIG, FORBIDDEN_PATH, silentErrors, toParams } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { tap } from 'rxjs';
import { DefinitionScreenConfig } from '../../definitions/definition-config';
import { moduleAbove } from '../../definitions/pages-above';
import { AuditPage, AuditTable } from '../audit-table/audit-table';
import { AuditReferences } from '../audit-table/record-names';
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
      [above]="above()"
    />
    <app-audit-table
      [load]="load"
      [describe]="reader.describe"
      [references]="names()"
      [subject]="configs().length ? reader.subject : null"
      (refused)="showForbidden()"
    />
  `,
})
export class ModuleHistory {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly root = `${inject(APP_CONFIG).apiBaseUrl}/v1`;
  protected readonly reader = inject(DefinitionHistoryReader);

  /** The module's schema, from the route data. */
  readonly module = input.required<string>();
  /** From the route data: the module's definition types, to name and link the entry of each change. */
  readonly configs = input([], {
    transform: (configs: readonly DefinitionScreenConfig[] | undefined) => configs ?? [],
  });
  /** From the route data: the module's API looks up definitions of all its types at once. */
  readonly sharedLookup = input<boolean>();
  /** From the route data: where the names behind the ids of the module's other records come from. */
  readonly references = input<() => AuditReferences>();

  private readonly injector = inject(Injector);
  protected readonly names = computed(() => {
    const references = this.references();
    return references ? runInInjectionContext(this.injector, references) : {};
  });

  protected readonly above = computed(() => [moduleAbove(this.module())]);

  /** The route lets in who holds the permission in a branch. The API asks for it in the whole organization. */
  protected showForbidden(): void {
    void this.router.navigateByUrl(FORBIDDEN_PATH, { skipLocationChange: true });
  }

  protected readonly load = (page: number, pageSize: number) =>
    this.http
      .get<AuditPage>(`${this.root}/audit`, {
        params: toParams({ module: this.module(), page, pageSize }),
        context: silentErrors(),
      })
      .pipe(
        tap(({ items }) =>
          this.reader.read(items, this.configs(), this.sharedLookup() ? this.module() : null),
        ),
      );
}
