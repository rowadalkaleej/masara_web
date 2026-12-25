import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DefinitionApis, DefinitionSummary } from '@shared';
import { EMPTY, catchError, map, switchMap } from 'rxjs';
import { ACADEMIC } from '../data-access/catalog.api';
import { ItemDraft } from './checklist-draft';

/** More than a domain has skill areas. */
const ALL = 100;

/** Tells whether the goal of an item names a subject, which it does in the Academic domain only. */
@Injectable()
export class AcademicAreas {
  /** Whether a skill area is of the Academic domain, for those that were chosen here. */
  private readonly chosen = signal<ReadonlyMap<string, boolean>>(new Map());
  private readonly academic = signal<{ domain: string; areas: ReadonlySet<string> } | null>(null);

  constructor() {
    const apis = inject(DefinitionApis);
    const areas = apis.for('catalog.skill_area');
    apis
      .for('catalog.domain')
      .lookup({ search: ACADEMIC, includeInactive: true })
      .pipe(
        map((domains) => domains.find((d) => d.code === ACADEMIC)?.id),
        switchMap((domain) =>
          domain
            ? areas
                .lookup({ parentId: domain, includeInactive: true, limit: ALL })
                .pipe(map((found) => ({ domain, areas: new Set(found.map((a) => a.id)) })))
            : EMPTY,
        ),
        // Without them the item says itself whether it has a subject, and the API whether it needs one.
        catchError(() => EMPTY),
        takeUntilDestroyed(),
      )
      .subscribe((academic) => this.academic.set(academic));
  }

  learn(area: DefinitionSummary): void {
    const domain = this.academic()?.domain;
    if (domain) {
      this.chosen.update((all) => new Map(all).set(area.id, area.parentId === domain));
    }
  }

  readonly needsSubject = (item: ItemDraft): boolean => {
    const area = item.skillArea?.id;
    if (!area) return false;
    return this.chosen().get(area) ?? this.academic()?.areas.has(area) ?? item.subject !== null;
  };
}
