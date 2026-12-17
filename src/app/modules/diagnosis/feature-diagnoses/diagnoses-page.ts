import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  PageQuery,
  translationChanges,
} from '@shared';
import { catchError, of } from 'rxjs';
import { DiagnosesStore } from '../data-access/diagnoses.store';
import { CategoryNode, DiagnosisListItem, NATURES, STATUSES } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DP } from '../data-access/permissions';
import { DIALOG, diagnosisErrorKey } from '../ui/dx-ui';
import { InUseDialog, usageOf } from '../ui/in-use-dialog';
import { DxStatusChip } from '../ui/status-chip';
import { allNodes, pathOf } from '../feature-categories/tree';

/** The diagnoses (Diagnosis v2 step 1, frontend.md §3.2): search, category (with its sub-categories), status and
 * nature filters kept in the URL; activate, deactivate and delete from the row. */
@Component({
  selector: 'app-dx-diagnoses-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DiagnosesStore],
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    LocalNamePipe,
    DxStatusChip,
    MatButton,
    MatIconButton,
    MatIcon,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.diagnoses.title' | transloco"
      [subtitle]="'diagnosis.diagnoses.subtitle' | transloco"
    >
      <div actions>
        @if (canManage()) {
          <a matButton="filled" routerLink="new">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.diagnoses.add' | transloco }}
          </a>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <mat-form-field class="grow">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="store.query().search"
          (ngModelChange)="store.patch({ search: $event })"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'diagnosis.diagnoses.search' | transloco"
        />
      </mat-form-field>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.category' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="store.query().categoryId ?? null"
            (ngModelChange)="store.patch({ categoryId: $event })"
            [aria-label]="'diagnosis.fields.category' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            @for (c of categories(); track c.id) {
              <mat-option [value]="c.id">
                <span [style.padding-inline-start.px]="(c.level - 1) * 16">{{
                  c | localName
                }}</span>
              </mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.status' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="store.query().status ?? null"
            (ngModelChange)="store.patch({ status: $event })"
            [aria-label]="'diagnosis.fields.status' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ 'diagnosis.statuses.' + s | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'diagnosis.fields.nature' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="store.query().nature ?? null"
            (ngModelChange)="store.patch({ nature: $event })"
            [aria-label]="'diagnosis.fields.nature' | transloco"
          >
            <mat-option [value]="null">{{ 'diagnosis.common.all' | transloco }}</mat-option>
            @for (n of natures; track n) {
              <mat-option [value]="n">{{ 'diagnosis.natures.' + n | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
    <app-data-table
      [columns]="columns()"
      [items]="store.page().items"
      [totalCount]="store.page().totalCount"
      [page]="store.query().page"
      [pageSize]="store.query().pageSize"
      [sort]="store.query().sort ?? undefined"
      [loading]="store.loading()"
      (pageChange)="paged($event)"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('code') {
            <span dir="ltr" class="mono">{{ row.code }}</span>
          }
          @case ('name') {
            <a [routerLink]="row.id">{{ row | localName }}</a>
          }
          @case ('abbreviation') {
            <span dir="ltr">{{ row.abbreviation ?? '—' }}</span>
          }
          @case ('category') {
            {{ categoryPath(row) }}
          }
          @case ('nature') {
            {{ 'diagnosis.natures.' + row.nature | transloco }}
          }
          @case ('codes') {
            <span dir="ltr" class="mono">{{ row.standardCodes.join(' · ') || '—' }}</span>
          }
          @case ('status') {
            <app-dx-status [status]="row.status" />
          }
          @case ('actions') {
            @if (canManage()) {
              <button
                matIconButton
                type="button"
                [matMenuTriggerFor]="menu"
                [attr.aria-label]="'common.actions' | transloco"
              >
                <mat-icon svgIcon="more_vert" />
              </button>
              <mat-menu #menu="matMenu">
                <a mat-menu-item [routerLink]="row.id">{{ 'diagnosis.common.open' | transloco }}</a>
                @if (row.status === 'Active') {
                  <button mat-menu-item type="button" (click)="setActive(row, false)">
                    {{ 'diagnosis.common.deactivate' | transloco }}
                  </button>
                } @else {
                  <button mat-menu-item type="button" (click)="setActive(row, true)">
                    {{ 'diagnosis.common.activate' | transloco }}
                  </button>
                }
                <button mat-menu-item type="button" (click)="remove(row)">
                  {{ 'common.remove' | transloco }}
                </button>
              </mat-menu>
            }
          }
        }
      </ng-template>
      <app-empty-state empty [title]="'diagnosis.diagnoses.empty' | transloco" />
    </app-data-table>
  `,
  styles: `
    .mono {
      font-family: ui-monospace, monospace;
      font-size: 13px;
    }
  `,
})
export class DiagnosesPage {
  protected readonly store = inject(DiagnosesStore);
  private readonly api = inject(DiagnosisApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly translations = translationChanges();

  protected readonly statuses = STATUSES;
  protected readonly natures = NATURES;
  protected readonly canManage = computed(() => this.auth.hasPermission(DP.definitionsManage));

  private readonly tree = toSignal(
    this.api.tree(true).pipe(catchError(() => of([] as CategoryNode[]))),
    {
      initialValue: [] as CategoryNode[],
    },
  );
  protected readonly categories = computed(() => allNodes(this.tree()));

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (k: string) => this.transloco.translate(k);
    return [
      { field: 'code', header: t('diagnosis.fields.code'), width: '7rem', sortable: true },
      { field: 'name', header: t('diagnosis.fields.name'), sortable: true },
      { field: 'abbreviation', header: t('diagnosis.fields.abbreviation'), width: '7rem' },
      { field: 'category', header: t('diagnosis.fields.category') },
      { field: 'nature', header: t('diagnosis.fields.nature'), width: '8rem' },
      { field: 'codes', header: t('diagnosis.diagnoses.codes') },
      { field: 'status', header: t('diagnosis.fields.status'), width: '7rem' },
      { field: 'actions', header: '', width: '4rem' },
    ];
  });

  protected categoryPath(row: DiagnosisListItem): string {
    const ar = this.language.code() === 'ar';
    const path = pathOf(this.tree(), row.categoryId, (n) => (ar ? n.nameAr : n.nameEn));
    return path || (ar ? row.categoryNameAr : row.categoryNameEn);
  }

  protected paged(p: PageQuery): void {
    this.store.query.update((q) => ({
      ...q,
      page: p.page,
      pageSize: p.pageSize,
      sort: p.sort ?? null,
    }));
  }

  protected setActive(row: DiagnosisListItem, active: boolean): void {
    this.api.setDiagnosisStatus(row.id, active).subscribe({
      next: () => {
        this.notifications.success('diagnosis.saved');
        this.store.refresh();
      },
      error: (e: ApiError) => {
        const key = diagnosisErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }

  protected async remove(row: DiagnosisListItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.diagnoses.deleteTitle',
      messageKey: 'diagnosis.common.deleteMessage',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteDiagnosis(row.id).subscribe({
      next: () => {
        this.notifications.success('diagnosis.deleted');
        this.store.refresh();
      },
      error: (e: ApiError) => {
        const usage = usageOf(e);
        if (e.status === 409 && usage.length) {
          this.dialog.open(InUseDialog, {
            ...DIALOG,
            data: { subject: 'diagnosis', name: `${row.nameAr} / ${row.nameEn}`, usage },
          });
          return;
        }
        const key = diagnosisErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
