import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ApiError,
  AuthService,
  BranchContextService,
  EffectiveSettingsService,
  NotificationService,
} from '@core';
import {
  ConfirmService,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  focusAfterRemoval,
  TextLangDirective,
} from '@shared';
import { ConfigurationApi } from '../data-access/configuration.api';
import { SettingCategory, SettingLevel, SettingRow, SettingsTarget } from '../data-access/models';
import { P } from '../data-access/permissions';
import { SettingEditorDialog, SettingEditorData } from '../ui/setting-editor-dialog';
import { SettingValueText, valueKey } from '../ui/setting-value';
import { SourceBadge } from '../ui/source-badge';
import { CONFIGURATION_ABOVE } from '../ui/pages-above';

/**
 * General (Global) and Branch Settings in one screen; the level and branch come from the route.
 * Category tabs, then each setting with its value, where it comes from (BR-CFG-005), whether this level
 * customizes it, and why it is read only. Customize opens the editor on the inherited value; Restore removes
 * this level's value after saying what it falls back to (BR-CFG-006).
 */
@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LocalNamePipe,
    SettingValueText,
    SourceBadge,
    MatButton,
    MatIcon,
    MatTabGroup,
    MatTab,
    MatFormField,
    MatSelect,
    MatOption,
    Skeleton,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'configuration.screens.' + level() + '.title' | transloco"
      [subtitle]="'configuration.screens.' + level() + '.subtitle' | transloco"
      [above]="above"
    >
      <div actions>
        @if (canViewHistory()) {
          <a
            matButton="outlined"
            routerLink="/configuration/history"
            [queryParams]="historyFilter()"
          >
            <mat-icon svgIcon="history" />
            {{ 'configuration.history.title' | transloco }}
          </a>
        }
      </div>
    </app-page-header>

    @if (level() === 'branch') {
      <div class="toolbar">
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'configuration.screens.branch.choose' | transloco
          }}</span>
          <mat-form-field class="branch">
            <mat-select
              [aria-label]="'configuration.screens.branch.choose' | transloco"
              [value]="branchId()"
              (valueChange)="chooseBranch($event)"
              id="settings-branch"
            >
              @for (b of branches(); track b.id) {
                <mat-option [value]="b.id"
                  ><span dir="ltr">{{ b.code }}</span> · <bdi>{{ b | localName }}</bdi></mat-option
                >
              }
            </mat-select>
          </mat-form-field>
        </div>
      </div>
    }

    @if (problem(); as p) {
      <app-empty-state [title]="'configuration.problems.' + p | transloco">
        <a matButton="outlined" routerLink="/configuration">{{
          'configuration.backToSettings' | transloco
        }}</a>
      </app-empty-state>
    } @else if (rows(); as list) {
      <mat-tab-group>
        @for (category of categories(); track category) {
          <mat-tab [label]="'configuration.categories.' + category | transloco">
            <ul class="rows has-gap" role="list">
              @for (row of byCategory()[category]; track row.key) {
                <li class="card row" [attr.data-key]="row.key">
                  <div class="text">
                    <h3>{{ 'configuration.settings.' + row.key + '.label' | transloco }}</h3>
                    <p class="muted">
                      {{ 'configuration.settings.' + row.key + '.description' | transloco }}
                    </p>
                  </div>
                  <div class="value">
                    <app-setting-value
                      [settingKey]="row.key"
                      [type]="row.valueType"
                      [value]="row.value"
                      [sensitive]="row.isSensitive"
                    />
                    <div class="tags">
                      <app-source-badge [source]="row.source" />
                      @if (level() !== 'global') {
                        <span class="state" [class.custom]="row.isOverridden">{{
                          (row.isOverridden
                            ? 'configuration.state.customized'
                            : 'configuration.state.inherited'
                          ) | transloco
                        }}</span>
                      }
                    </div>
                    @if (row.ignoredOverride) {
                      <p class="warn">{{ 'configuration.state.ignored' | transloco }}</p>
                    }
                  </div>
                  <div class="actions">
                    @if (row.canEdit) {
                      <button
                        matButton="outlined"
                        type="button"
                        data-after-removal="add"
                        [attr.data-removal-list]="row.key"
                        (click)="edit(row)"
                      >
                        {{
                          (row.isOverridden || level() === 'global'
                            ? 'configuration.actions.edit'
                            : 'configuration.actions.customize'
                          ) | transloco
                        }}
                      </button>
                      @if (row.isOverridden && level() !== 'global') {
                        <button
                          matButton
                          type="button"
                          [attr.data-removes]="row.key"
                          (click)="restore(row)"
                        >
                          {{ 'configuration.actions.restore' | transloco }}
                        </button>
                      }
                    } @else if (row.readOnlyReason) {
                      <span class="muted reason">{{
                        'configuration.readOnly.' + row.readOnlyReason | transloco
                      }}</span>
                    }
                  </div>
                </li>
              }
            </ul>
          </mat-tab>
        }
      </mat-tab-group>
    } @else if (level() !== 'branch' || branchId()) {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .toolbar .branch {
      inline-size: min(22rem, 100%);
    }
    .rows {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .row {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) auto;
      gap: 12px 24px;
      align-items: center;
    }
    @media (max-width: 760px) {
      .row {
        grid-template-columns: 1fr;
      }
    }
    h3 {
      margin: 0 0 4px;
      font-size: 15px;
    }
    .text p {
      margin: 0;
      font-size: 13px;
    }
    .value {
      display: grid;
      gap: 8px;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .state {
      font-size: 12px;
      color: var(--color-text-muted);
    }
    .state.custom {
      color: var(--color-primary-ink);
      font-weight: 600;
    }
    .warn {
      margin: 0;
      font-size: 12px;
      color: var(--color-warning);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: flex-end;
    }
    .reason {
      font-size: 12px;
    }
  `,
})
export class SettingsPage {
  private readonly api = inject(ConfigurationApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly effective = inject(EffectiveSettingsService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly branches = inject(BranchContextService).branches;

  /** From the route's data. */
  readonly level = input.required<SettingLevel>();
  /** From the route (`:branchId`) on Branch Settings. */
  readonly branchId = input<string>();
  protected readonly above = [CONFIGURATION_ABOVE];

  protected readonly rows = signal<SettingRow[] | null>(null);
  protected readonly problem = signal<'notFound' | 'organizationWideOnly' | null>(null);

  protected readonly canViewHistory = computed(() => this.auth.hasPermission(P.historyView));
  protected readonly target = computed<SettingsTarget>(() => ({
    level: this.level(),
    branchId: this.branchId(),
  }));
  protected readonly categories = computed<SettingCategory[]>(() => [
    ...new Set((this.rows() ?? []).map((r) => r.category)),
  ]);
  protected readonly byCategory = computed(() => {
    const groups: Partial<Record<SettingCategory, SettingRow[]>> = {};
    for (const row of this.rows() ?? []) {
      (groups[row.category] ??= []).push(row);
    }
    return groups as Record<SettingCategory, SettingRow[]>;
  });
  protected readonly historyFilter = computed(() => ({
    level: this.level(),
    branchId: this.level() === 'branch' ? this.branchId() : null,
  }));

  constructor() {
    focusAfterRemoval(this.rows);
    effect(() => {
      const target = this.target();
      untracked(() => this.load(target));
    });
  }

  protected chooseBranch(id: string): void {
    void this.router.navigate(['/configuration/settings/branches', id]);
  }

  protected edit(row: SettingRow): void {
    this.dialog
      .open<SettingEditorDialog, SettingEditorData, SettingRow | null>(SettingEditorDialog, {
        data: { row, target: this.target() },
        width: '32rem',
        maxWidth: 'calc(100vw - 32px)',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.replace(saved);
          this.notifications.success('configuration.saved');
          this.effective.reload();
        } else if (saved === null) {
          this.load(this.target());
        }
      });
  }

  protected async restore(row: SettingRow): Promise<void> {
    const shown = valueKey(row.key, row.valueType, row.inheritedValue, row.isSensitive);
    const ok = await this.confirm.ask({
      titleKey: 'configuration.restore.title',
      messageKey: 'configuration.restore.message',
      params: {
        value: shown.raw ?? this.translateKey(shown.key),
        source: this.translateKey(`configuration.source.${row.inheritedFrom}`),
      },
      acceptKey: 'configuration.actions.restore',
    });
    if (!ok) {
      return;
    }
    this.api.remove(row.key, this.target()).subscribe({
      next: (saved) => {
        this.replace(saved);
        this.notifications.success('configuration.restored');
        this.effective.reload();
      },
      error: () => this.load(this.target()),
    });
  }

  private translateKey(key: string): string {
    return this.transloco.translate(key);
  }

  private replace(saved: SettingRow): void {
    this.rows.update((list) => list?.map((r) => (r.key === saved.key ? saved : r)) ?? null);
  }

  private load(target: SettingsTarget): void {
    if (target.level === 'branch' && !target.branchId) {
      return;
    }
    this.problem.set(null);
    this.api.settings(target).subscribe({
      next: (rows) => this.rows.set(rows),
      error: (error: ApiError) => {
        this.rows.set(null);
        this.problem.set(
          error.code === 'configuration.settings.organization_wide_only'
            ? 'organizationWideOnly'
            : 'notFound',
        );
      },
    });
  }
}
