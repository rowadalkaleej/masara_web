import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BranchContextService, LanguageService } from '@core';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
} from '@shared';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { ConfigurationApi } from '../data-access/configuration.api';
import { Page, SettingCategory, SettingChange, SettingLevel } from '../data-access/models';
import { SettingValueText } from '../ui/setting-value';

const CATEGORIES: SettingCategory[] = ['general', 'localization', 'security'];
const LEVELS: SettingLevel[] = ['global', 'branch'];

/**
 * Settings History (BR-CFG-008, BR-012): who changed which setting, where, when, from what to what. Filters
 * live in the URL, so a filtered view can be linked from a settings row and survives a reload. A sensitive
 * setting's values are never shown.
 */
@Component({
  selector: 'app-settings-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    AppDatePipe,
    LocalNamePipe,
    SettingValueText,
    MatButton,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'configuration.history.title' | transloco"
      [subtitle]="'configuration.history.subtitle' | transloco"
    />

    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.category' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [aria-label]="'configuration.history.category' | transloco"
            [ngModel]="category() ?? null"
            (ngModelChange)="filter({ category: $event })"
          >
            <mat-option [value]="null">{{ 'configuration.history.all' | transloco }}</mat-option>
            @for (c of categoryOptions; track c) {
              <mat-option [value]="c">{{ 'configuration.categories.' + c | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.level' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [aria-label]="'configuration.history.level' | transloco"
            [ngModel]="level() ?? null"
            (ngModelChange)="filter({ level: $event })"
          >
            <mat-option [value]="null">{{ 'configuration.history.all' | transloco }}</mat-option>
            @for (l of levelOptions; track l) {
              <mat-option [value]="l">{{ 'configuration.levels.' + l | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.branch' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [aria-label]="'configuration.history.branch' | transloco"
            [ngModel]="branchId() ?? null"
            (ngModelChange)="filter({ branchId: $event })"
          >
            <mat-option [value]="null">{{ 'configuration.history.all' | transloco }}</mat-option>
            @for (b of branches(); track b.id) {
              <mat-option [value]="b.id"
                ><span dir="ltr">{{ b.code }}</span> · {{ b | localName }}</mat-option
              >
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.from' | transloco
        }}</span>
        <mat-form-field>
          <input
            matInput
            [attr.aria-label]="'configuration.history.from' | transloco"
            type="date"
            [ngModel]="from() ?? ''"
            (ngModelChange)="filter({ from: $event })"
          />
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.to' | transloco
        }}</span>
        <mat-form-field>
          <input
            matInput
            [attr.aria-label]="'configuration.history.to' | transloco"
            type="date"
            [ngModel]="to() ?? ''"
            (ngModelChange)="filter({ to: $event })"
          />
        </mat-form-field>
      </div>
      @if (key()) {
        <button matButton type="button" class="key" (click)="filter({ key: null })">
          {{ 'configuration.settings.' + key() + '.label' | transloco }} ✕
        </button>
      }
    </div>

    <app-data-table
      [columns]="columns()"
      [items]="result().items"
      [totalCount]="result().totalCount"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="loading()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('changedAt') {
            <span dir="ltr">{{ row.changedAt | appDate: 'datetime' }}</span>
          }
          @case ('user') {
            {{ row.changedByName ?? row.changedByEmail ?? '—' }}
          }
          @case ('setting') {
            {{ 'configuration.settings.' + row.key + '.label' | transloco }}
          }
          @case ('where') {
            {{ 'configuration.levels.' + row.level | transloco }}
            @if (row.branchCode) {
              · <span dir="ltr">{{ row.branchCode }}</span>
            }
          }
          @case ('change') {
            {{ 'configuration.changeTypes.' + row.changeType | transloco }}
          }
          @case ('values') {
            @if (row.masked) {
              <span class="muted">{{ 'configuration.history.masked' | transloco }}</span>
            } @else {
              <app-setting-value
                [settingKey]="row.key"
                [type]="typeOf(row)"
                [value]="row.oldValue"
              />
              <!-- Points from the old value to the new one in either reading direction. -->
              <span aria-hidden="true">{{ language.dir() === 'rtl' ? '←' : '→' }}</span>
              <app-setting-value
                [settingKey]="row.key"
                [type]="typeOf(row)"
                [value]="row.newValue"
              />
            }
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'configuration.history.empty' | transloco" />
    </app-data-table>
  `,
  styles: ``,
})
export class SettingsHistory {
  private readonly api = inject(ConfigurationApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly branches = inject(BranchContextService).branches;
  protected readonly language = inject(LanguageService);

  // Query parameters (component input binding).
  readonly key = input<string>();
  readonly category = input<SettingCategory>();
  readonly level = input<SettingLevel>();
  readonly branchId = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();

  protected readonly categoryOptions = CATEGORIES;
  protected readonly levelOptions = LEVELS;
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
  protected readonly loading = signal(false);
  private readonly translations = translationChanges();
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.lang();
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'changedAt', header: t('configuration.history.when'), width: '10rem' },
      { field: 'user', header: t('configuration.history.who'), width: '12rem' },
      { field: 'setting', header: t('configuration.history.setting') },
      { field: 'where', header: t('configuration.history.where'), width: '10rem' },
      { field: 'change', header: t('configuration.history.change'), width: '10rem' },
      { field: 'values', header: t('configuration.history.values') },
    ];
  });

  private readonly query = computed(() => ({
    ...this.paging(),
    key: this.key(),
    category: this.category(),
    level: this.level(),
    branchId: this.branchId(),
    // Whole days in the browser's time; the API compares instants.
    from: this.from() ? new Date(`${this.from()}T00:00:00`).toISOString() : null,
    to: this.to()
      ? new Date(new Date(`${this.to()}T00:00:00`).getTime() + 86_400_000).toISOString()
      : null,
  }));

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      switchMap((query) => {
        this.loading.set(true);
        return this.api.history(query).pipe(
          catchError(() =>
            of<Page<SettingChange>>({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
          ),
          map((page) => {
            this.loading.set(false);
            return page;
          }),
        );
      }),
      startWith<Page<SettingChange>>({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
    ),
    { requireSync: true },
  );

  /** Values are shown as text; enum and language values are translated by their setting's key. */
  protected typeOf(row: SettingChange): 'enum' | 'language' | 'boolean' | 'string' {
    if (row.key === 'localization.defaultLanguage') {
      return 'language';
    }
    const v = row.newValue ?? row.oldValue;
    if (typeof v === 'boolean') {
      return 'boolean';
    }
    return row.category === 'localization' && row.key !== 'localization.timeZone'
      ? 'enum'
      : 'string';
  }

  protected filter(change: Record<string, string | null>): void {
    this.paging.update((p) => ({ ...p, page: 1 }));
    void this.router.navigate([], {
      queryParams: Object.fromEntries(
        Object.entries(change).map(([k, v]) => [k, v === '' || v === null ? null : v]),
      ),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
