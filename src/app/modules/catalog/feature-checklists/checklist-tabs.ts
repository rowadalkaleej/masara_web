import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  DefinitionDetails,
  DefinitionEntryTabs,
  LoadFailed,
  Tag,
  translationChanges,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { Subscription } from 'rxjs';
import {
  ChecklistDetails,
  ChecklistVersionSummary,
  ChecklistsApi,
} from '../data-access/checklists.api';
import { ChecklistSections } from './checklist-sections';

const ITEMS = 'items';
const VERSIONS = 'versions';

/** What the page of a checklist shows beside its fields: the items of the current version, and every version. */
@Injectable()
export class ChecklistTabs implements DefinitionEntryTabs {
  private readonly api = inject(ChecklistsApi);

  readonly component = ChecklistTab;
  /** Nothing is changed on these tabs. */
  readonly changes = signal(0);
  readonly checklist = signal<ChecklistDetails | null>(null);
  /** Null until they are read. */
  readonly versions = signal<readonly ChecklistVersionSummary[] | null>(null);
  readonly failed = signal(false);

  private id = '';
  private reading?: Subscription;

  readonly sections = computed(() => this.checklist()?.sections ?? []);
  readonly tabs = computed(() => [
    {
      key: ITEMS,
      labelKey: 'catalog.checklists.items',
      count: this.sections().reduce((sum, s) => sum + s.items.length, 0),
    },
    { key: VERSIONS, labelKey: 'catalog.checklists.versions', count: this.versions()?.length },
  ]);

  read(_type: string, id: string): void {
    this.id = id;
    this.checklist.set(null);
    this.versions.set(null);
    this.load();
  }

  /** The page reads the items together with the checklist. */
  show(entry: DefinitionDetails): void {
    this.checklist.set(entry as ChecklistDetails);
  }

  load(): void {
    this.failed.set(false);
    this.reading?.unsubscribe();
    this.reading = this.api.versions(this.id).subscribe({
      next: (versions) => this.versions.set(versions),
      error: () => this.failed.set(true),
    });
  }
}

/** One of the two tabs. */
@Component({
  selector: 'app-checklist-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PersonNamePipe,
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    DataTable,
    LoadFailed,
    Tag,
    ChecklistSections,
    TextLangDirective,
  ],
  template: `
    @if (tab() === items) {
      <p class="muted">{{ 'catalog.checklists.itemsNote' | transloco }}</p>
      <app-checklist-sections [sections]="page.sections()" [linked]="true" />
    } @else if (page.failed()) {
      <app-load-failed (retry)="page.load()" />
    } @else {
      <p class="muted">{{ 'catalog.checklists.versionsNote' | transloco }}</p>
      <app-data-table
        [name]="'catalog.checklists.versions' | transloco"
        [columns]="columns()"
        [items]="page.versions() ?? []"
        [paginated]="false"
        [loading]="page.versions() === null"
        dataKey="number"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('number') {
              <a
                [routerLink]="['/catalog/checklists', page.checklist()?.id, 'versions', row.number]"
                >{{ 'catalog.checklists.version' | transloco: { n: row.number } }}</a
              >
            }
            @case ('state') {
              <span class="tags">
                @if (row.isCurrent) {
                  <app-tag tone="information">{{
                    'catalog.checklists.current' | transloco
                  }}</app-tag>
                }
                @if (row.isUsed) {
                  <app-tag>{{ 'catalog.checklists.used' | transloco }}</app-tag>
                }
              </span>
            }
            @case ('itemCount') {
              {{ row.itemCount }}
            }
            @case ('createdAt') {
              {{ row.createdAt | appDate }}
            }
            @case ('createdByName') {
              <bdi>{{ (row | personName: 'createdBy') ?? '—' }}</bdi>
            }
          }
        </ng-template>
      </app-data-table>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block-start: 16px;
    }
    p {
      margin: 0 0 16px;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class ChecklistTab {
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly page = inject(ChecklistTabs);

  readonly tab = input.required<string>();

  protected readonly items = ITEMS;

  protected readonly columns = computed((): DataTableColumn[] => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'number', header: t('catalog.checklists.versionLabel') },
      { field: 'state', header: t('definitions.fields.status') },
      { field: 'itemCount', header: t('catalog.checklists.items'), width: '8rem', numeric: true },
      { field: 'createdAt', header: t('definitions.fields.createdAt'), width: '10rem' },
      { field: 'createdByName', header: t('catalog.checklists.createdBy'), width: '12rem' },
    ];
  });
}
