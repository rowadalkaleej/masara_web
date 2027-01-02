import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BranchContextService, LanguageService } from '@core';
import {
  AppDatePipe,
  DataTable,
  DataTableColumn,
  DateField,
  EmptyState,
  Loaded,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
  wholeDays,
  TextLangDirective,
  PersonNamePipe,
} from '@shared';
import { ConfigurationApi } from '../data-access/configuration.api';
import { SettingCategory, SettingChange, SettingLevel } from '../data-access/models';
import { SettingValueText } from '../ui/setting-value';
import { CONFIGURATION_ABOVE } from '../ui/pages-above';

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
    PersonNamePipe,
    FormsModule,
    TranslocoPipe,
    PageHeader,
    DataTable,
    DateField,
    EmptyState,
    AppDatePipe,
    LocalNamePipe,
    SettingValueText,
    MatButton,
    MatFormField,
    MatSelect,
    MatOption,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'configuration.history.title' | transloco"
      [subtitle]="'configuration.history.subtitle' | transloco"
      [above]="above"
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
                ><span dir="ltr">{{ b.code }}</span> · <bdi>{{ b | localName }}</bdi></mat-option
              >
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.from' | transloco
        }}</span>
        <app-date-field
          inputId="history-from"
          [label]="'configuration.history.from' | transloco"
          [ngModel]="from() ?? ''"
          (ngModelChange)="filter({ from: $event })"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'configuration.history.to' | transloco
        }}</span>
        <app-date-field
          inputId="history-to"
          [label]="'configuration.history.to' | transloco"
          [ngModel]="to() ?? ''"
          (ngModelChange)="filter({ to: $event })"
        />
      </div>
      @if (key()) {
        <button matButton type="button" class="key" (click)="filter({ key: null })">
          {{ 'configuration.settings.' + key() + '.label' | transloco }} ✕
        </button>
      }
    </div>

    <app-data-table
      [name]="'configuration.history.title' | transloco"
      [columns]="columns()"
      [items]="list.value()?.items ?? []"
      [totalCount]="list.value()?.totalCount ?? 0"
      [page]="paging().page"
      [pageSize]="paging().pageSize"
      [loading]="list.loading()"
      [failed]="list.failed()"
      (retry)="list.reload()"
      (pageChange)="paging.set($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('changedAt') {
            <span dir="ltr">{{ row.changedAt | appDate: 'datetime' }}</span>
          }
          @case ('user') {
            <bdi>{{ (row | personName: 'changedBy') ?? row.changedByEmail ?? '—' }}</bdi>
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
  protected readonly above = [CONFIGURATION_ABOVE];

  protected readonly categoryOptions = CATEGORIES;
  protected readonly levelOptions = LEVELS;
  protected readonly paging = signal<PageQuery>({ page: 1, pageSize: 20 });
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
    ...wholeDays(this.from(), this.to()),
  }));

  protected readonly list = Loaded.paged(() => this.api.history(this.query()), 0);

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
