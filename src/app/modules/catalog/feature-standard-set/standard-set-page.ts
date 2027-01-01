import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  DefinitionApis,
  DefinitionSummary,
  DefinitionTypes,
  EmptyState,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  ReviewBadge,
  StatusBadge,
  Tag,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { CatalogApi, StandardEntry } from '../data-access/catalog.api';
import { P } from '../data-access/permissions';
import { SessionFormsApi } from '../data-access/session-forms.api';
import { CATALOG_ABOVE } from '../ui/pages-above';

const DISCIPLINE = 'catalog.discipline';
const SKILL_ITEM = 'catalog.skill_item';

/**
 * The standard set: the entries offered to every student, whatever their diagnoses, one tab per entry kind the
 * API returns. The skill items can be narrowed to one discipline: those are its standard skill items.
 */
@Component({
  selector: 'app-standard-set-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    PageHeader,
    DataTable,
    EmptyState,
    LoadFailed,
    ReviewBadge,
    StatusBadge,
    Tag,
    DefinitionPicker,
    MatButton,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatSelect,
    MatOption,
    MatTabGroup,
    MatTab,
    MatTabContent,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'catalog.standardSet.title' | transloco"
      [subtitle]="'catalog.standardSet.subtitle' | transloco"
      [above]="above"
    />
    @if (!canManage()) {
      <div class="alert alert-info readonly">{{ 'definitions.readOnly' | transloco }}</div>
    }
    @if (failed()) {
      <app-load-failed (retry)="reload.set(reload() + 1)" />
    } @else if (!data()) {
      <app-skeleton kind="list" />
    } @else {
      <mat-tab-group>
        @for (k of kinds(); track k.type) {
          <mat-tab [label]="(k.labelKey | transloco) + ' (' + k.total + ')'">
            <ng-template matTabContent>
              <div class="toolbar">
                @if (canManage()) {
                  <div class="filter grow">
                    <span class="filter-label" aria-hidden="true">{{
                      'catalog.standardSet.pick' | transloco
                    }}</span>
                    <app-definition-picker
                      [type]="k.type"
                      [multiple]="true"
                      [exclude]="k.ids"
                      [limit]="500"
                      [ngModel]="chosen()[k.type] ?? []"
                      (ngModelChange)="choose(k.type, $event)"
                      [label]="'catalog.standardSet.pick' | transloco"
                    />
                  </div>
                  <button
                    matButton="filled"
                    type="button"
                    class="add"
                    [attr.data-after-removal]="chosen()[k.type]?.length ? 'add' : null"
                    [appWaits]="saving()"
                    [notNow]="!chosen()[k.type]?.length && 'common.nothingChosen'"
                    (click)="add(k.type)"
                  >
                    <mat-icon svgIcon="add" /> {{ 'catalog.standardSet.add' | transloco }}
                  </button>
                }
                @if (k.type === skillItem) {
                  <div class="filter">
                    <span class="filter-label" aria-hidden="true">{{
                      'catalog.fields.discipline' | transloco
                    }}</span>
                    <mat-form-field>
                      <mat-select
                        [ngModel]="discipline()"
                        (ngModelChange)="discipline.set($event)"
                        [aria-label]="'catalog.fields.discipline' | transloco"
                      >
                        <mat-option [value]="null">{{
                          'definitions.list.any' | transloco
                        }}</mat-option>
                        @for (d of disciplines(); track d.id) {
                          <mat-option [value]="d.id"
                            ><bdi>{{ d | localName }}</bdi></mat-option
                          >
                        }
                      </mat-select>
                    </mat-form-field>
                  </div>
                }
              </div>
              <app-data-table
                [name]="k.labelKey | transloco"
                [columns]="k.columns"
                [items]="k.rows"
                [paginated]="false"
              >
                <ng-template #cell let-row let-column="column">
                  @switch (column.field) {
                    @case ('code') {
                      <a [routerLink]="[k.route, row.id]" dir="ltr" class="mono">{{ row.code }}</a>
                    }
                    @case ('name') {
                      <span [class.muted]="!row.isEffectivelyActive"
                        ><bdi>{{ row | localName }}</bdi></span
                      >
                      @if (marks().get(row.id); as mark) {
                        <app-tag class="mark" tone="waiting">{{ mark | transloco }}</app-tag>
                      }
                    }
                    @case ('discipline') {
                      @if (disciplineOf(row); as d) {
                        <bdi>{{ d | localName }}</bdi>
                      } @else {
                        —
                      }
                    }
                    @case ('review') {
                      <app-review-badge [reviewed]="row.isReviewed" />
                    }
                    @case ('status') {
                      @if (row.isActive && !row.isEffectivelyActive) {
                        <app-tag>{{ 'definitions.list.parentInactive' | transloco }}</app-tag>
                      } @else {
                        <app-status-badge [status]="row.isActive ? 'active' : 'inactive'" />
                      }
                    }
                    @case ('actions') {
                      <button
                        matIconButton
                        type="button"
                        data-removes
                        [appWaits]="saving()"
                        (click)="remove(row)"
                        [attr.aria-label]="('common.remove' | transloco) + ' ' + row.code"
                      >
                        <mat-icon svgIcon="delete" />
                      </button>
                    }
                  }
                </ng-template>
                <app-empty-state empty [title]="'catalog.standardSet.empty' | transloco" />
              </app-data-table>
            </ng-template>
          </mat-tab>
        }
      </mat-tab-group>
    }
  `,
  styles: `
    .mark {
      margin-inline-start: 8px;
    }
  `,
})
export class StandardSetPage {
  private readonly api = inject(CatalogApi);
  private readonly apis = inject(DefinitionApis);
  private readonly types = inject(DefinitionTypes);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly above = [CATALOG_ABOVE];
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly skillItem = SKILL_ITEM;
  protected readonly canManage = computed(() => this.auth.hasPermission(P.specialEducationManage));
  protected readonly saving = signal(false);
  /** The entries picked to be added, by their kind. */
  protected readonly chosen = signal<Readonly<Record<string, string[]>>>({});
  protected readonly discipline = signal<string | null>(null);
  protected readonly reload = signal(0);
  protected readonly failed = signal(false);

  protected readonly disciplines = toSignal(
    this.apis
      .for(DISCIPLINE)
      .lookup({ includeInactive: true, limit: 500 })
      .pipe(catchError(() => of<DefinitionSummary[]>([]))),
    { initialValue: [] as DefinitionSummary[] },
  );

  /** Null until it is loaded. */
  protected readonly data = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() =>
        this.api.standardSet().pipe(
          map((set) => set.kinds),
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  /** Of the session forms, beside their names. */
  protected readonly marks = toSignal(inject(SessionFormsApi).marks(), {
    initialValue: new Map<string, string>(),
  });

  protected readonly kinds = computed(() => {
    const discipline = this.discipline();
    return (this.data() ?? []).map((k) => {
      const info = this.types.find(k.type);
      return {
        type: k.type,
        route: info?.route ?? `/catalog/${k.segment}`,
        labelKey: info?.labelKey ?? k.type,
        total: k.entries.length,
        ids: k.entries.map((e) => e.id),
        columns: this.columns(k.type),
        rows:
          k.type === SKILL_ITEM && discipline
            ? k.entries.filter((e) => e.attributes['discipline'] === discipline)
            : k.entries,
      };
    });
  });

  constructor() {
    focusAfterRemoval(() => this.kinds());
  }

  protected disciplineOf(entry: StandardEntry): DefinitionSummary | undefined {
    return this.disciplines().find((d) => d.id === entry.attributes['discipline']);
  }

  protected choose(kind: string, ids: string[]): void {
    this.chosen.update((chosen) => ({ ...chosen, [kind]: ids }));
  }

  protected add(kind: string): void {
    this.saving.set(true);
    forkJoin(
      this.chosen()[kind].map((id) =>
        this.api.addToStandardSet(id).pipe(
          map(() => null),
          catchError((error: ApiError) => of({ id, error })),
        ),
      ),
    ).subscribe((results) => {
      const failures = results.filter((r) => r !== null);
      this.saving.set(false);
      this.choose(
        kind,
        failures.map((f) => f.id),
      );
      // An entry of another discipline must not seem lost.
      this.discipline.set(null);
      if (failures.length) {
        this.explain(failures[0].error);
      } else {
        this.notifications.success('catalog.standardSet.added');
      }
      this.reload.update((n) => n + 1);
    });
  }

  protected remove(entry: StandardEntry): void {
    this.saving.set(true);
    this.api.removeFromStandardSet(entry.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success('catalog.standardSet.removed');
        this.reload.update((n) => n + 1);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.explain(error);
        this.reload.update((n) => n + 1);
      },
    });
  }

  private explain(error: ApiError): void {
    const key = inlineApiErrorKey(error);
    if (key) {
      this.notifications.error(key, error.args);
    }
  }

  private columns(type: string): DataTableColumn[] {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'code', header: t('definitions.fields.code'), width: '9rem' },
      { field: 'name', header: t('definitions.fields.name') },
      ...(type === SKILL_ITEM
        ? [{ field: 'discipline', header: t('catalog.fields.discipline') }]
        : []),
      ...(this.settings.showReviewBadges()
        ? [{ field: 'review', header: t('definitions.review.label'), width: '9rem' }]
        : []),
      { field: 'status', header: t('definitions.fields.status'), width: '8rem' },
      ...(this.canManage() ? [{ field: 'actions', header: '', width: '4rem' }] : []),
    ];
  }
}
