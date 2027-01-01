import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AuditTable,
  ConfirmService,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  Tag,
  TagTone,
  WaitsDirective,
  focusAfterRemoval,
  inlineApiErrorKey,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { firstValueFrom } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { AcademicYearDetails, TermItem, YearStatus } from '../data-access/models';
import { P } from '../data-access/permissions';
import { DayRangePipe } from '../ui/day';
import { TermDialog, TermDialogData, YearDialog, YearDialogData } from '../ui/calendar-dialogs';
import { TermTimeline } from '../ui/term-timeline';
import { EDUCATION_ABOVE } from '../ui/pages-above';

export const YEAR_TONE: Record<string, TagTone> = {
  Planned: 'neutral',
  Active: 'success',
  Completed: 'information',
  Archived: 'neutral',
  Current: 'success',
  Closed: 'information',
};

/** The academic years of the one calendar (FR-EDU-001), with their lifecycle states; one is Active at a time. */
@Component({
  selector: 'app-academic-years',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    Skeleton,
    Tag,
    LocalNamePipe,
    DayRangePipe,
    MatButton,
    MatIcon,
    MatSlideToggle,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'education.years.title' | transloco"
      [subtitle]="'education.years.subtitle' | transloco"
      [above]="above"
    >
      <div actions>
        @if (canManage()) {
          <button matButton="filled" type="button" (click)="create()">
            <mat-icon svgIcon="add" /> {{ 'education.years.new' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    <div class="toolbar">
      <mat-slide-toggle [checked]="archived()" (change)="archived.set($event.checked)">{{
        'education.years.showArchived' | transloco
      }}</mat-slide-toggle>
    </div>
    @if (years.failed()) {
      <app-load-failed (retry)="years.reload()" />
    } @else if (years.value(); as known) {
      <div class="card list">
        @for (y of known; track y.id) {
          <a class="row" [routerLink]="y.id">
            <strong
              ><bdi>{{ y | localName }}</bdi></strong
            >
            <span class="muted">{{ y.startDate | dayRange: y.endDate }}</span>
            <app-tag [tone]="tone[y.status]">{{
              'education.status.' + y.status | transloco
            }}</app-tag>
          </a>
        } @empty {
          <app-empty-state [title]="'education.years.empty' | transloco" />
        }
      </div>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .list {
      padding: 0;
    }
    .row {
      display: grid;
      grid-template-columns: 2fr 2fr auto;
      gap: 12px;
      align-items: center;
      padding: 12px 16px;
      border-block-end: 1px solid var(--color-border);
      color: inherit;
      text-decoration: none;
    }
    .row:hover {
      background: var(--color-surface-muted);
    }
    @media (max-width: 640px) {
      .row {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AcademicYears {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly tone = YEAR_TONE;
  protected readonly archived = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.calendarManage));
  protected readonly years = Loaded.following(() => this.api.years(this.archived()));

  protected async create(): Promise<void> {
    const ref = this.dialog.open<YearDialog, YearDialogData, AcademicYearDetails>(YearDialog, {
      data: { save: (input) => this.api.createYear(input) },
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    const year = await firstValueFrom(ref.afterClosed());
    if (year) {
      this.notifications.success('education.years.saved');
      void this.router.navigate(['/education/academic-years', year.id]);
    }
  }
}

/** One academic year: dates, lifecycle actions (activating a completed year reopens it), and the term timeline and editor. */
@Component({
  selector: 'app-academic-year-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    DataTable,
    EmptyState,
    Tag,
    LocalNamePipe,
    DayRangePipe,
    TermTimeline,
    AuditTable,
    LoadFailed,
    Skeleton,
    MatButton,
    MatIconButton,
    MatIcon,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (year.value(); as y) {
      <app-page-header
        [title]="y | localName"
        [subtitle]="y.startDate | dayRange: y.endDate"
        [above]="above"
      >
        <div actions class="actions">
          @if (canManage()) {
            @if (y.status !== 'Archived') {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="year.loading()"
                (click)="edit(y)"
              >
                <mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}
              </button>
            }
            @for (a of actionsFor(y.status); track a) {
              <button
                matButton="filled"
                type="button"
                data-removes="status"
                data-after-removal="add"
                data-removal-list="status"
                [appWaits]="year.loading()"
                (click)="act(y, a)"
              >
                {{ 'education.years.actions.' + a | transloco }}
              </button>
            }
          }
        </div>
      </app-page-header>
      <div
        class="card strip"
        role="list"
        [attr.aria-label]="'definitions.fields.status' | transloco"
      >
        @for (s of lifecycle; track s) {
          <span role="listitem" class="step" [class.current]="s === y.status">
            {{ 'education.status.' + s | transloco }}
          </span>
        }
      </div>
      @if (y.descriptionAr || y.descriptionEn) {
        <div class="card">
          <p lang="ar" dir="rtl">{{ y.descriptionAr }}</p>
          <p lang="en" dir="ltr">{{ y.descriptionEn }}</p>
        </div>
      }
      <section class="card">
        <div class="section-head">
          <h2 class="card-title">{{ 'education.terms.title' | transloco }}</h2>
          @if (canManage() && y.status !== 'Archived') {
            <button
              matButton="filled"
              type="button"
              data-after-removal="add"
              [appWaits]="year.loading()"
              (click)="addTerm(y)"
            >
              <mat-icon svgIcon="add" /> {{ 'education.terms.new' | transloco }}
            </button>
          }
        </div>
        <app-term-timeline [start]="y.startDate" [end]="y.endDate" [terms]="y.terms" />
        <app-data-table
          [name]="'education.terms.title' | transloco"
          class="terms"
          [columns]="columns()"
          [items]="y.terms"
          [paginated]="false"
        >
          <ng-template #cell let-t let-column="column">
            @switch (column.field) {
              @case ('sequence') {
                {{ t.sequence }}
              }
              @case ('name') {
                <bdi>{{ t | localName }}</bdi>
              }
              @case ('kind') {
                {{ 'education.terms.kinds.' + t.kind | transloco }}
              }
              @case ('dates') {
                {{ t.startDate | dayRange: t.endDate }}
              }
              @case ('status') {
                <app-tag [tone]="tone[t.status] ?? 'neutral'">{{
                  'education.status.' + t.status | transloco
                }}</app-tag>
              }
              @case ('actions') {
                <button
                  matIconButton
                  type="button"
                  [appWaits]="year.loading()"
                  (click)="editTerm(y, t)"
                  [attr.aria-label]="
                    ('definitions.actions.edit' | transloco) + ' ' + (t | localName)
                  "
                >
                  <mat-icon svgIcon="edit" />
                </button>
                <button
                  matIconButton
                  type="button"
                  data-removes
                  [appWaits]="year.loading()"
                  (click)="deleteTerm(t)"
                  [attr.aria-label]="
                    ('definitions.actions.delete' | transloco) + ' ' + (t | localName)
                  "
                >
                  <mat-icon svgIcon="delete" />
                </button>
              }
            }
          </ng-template>
          <app-empty-state empty [title]="'education.terms.empty' | transloco" />
        </app-data-table>
      </section>
      @if (canViewHistory()) {
        <section class="card">
          <h2 class="card-title">{{ 'audit.history' | transloco }}</h2>
          <app-audit-table [load]="history" (refused)="historyRefused.set(true)" />
        </section>
      }
    } @else if (year.failed()) {
      <app-page-header [title]="'education.years.title' | transloco" [above]="above" />
      <app-load-failed (retry)="year.reload()" />
    } @else {
      <app-skeleton kind="form" />
    }
  `,
  styles: `
    .actions,
    .section-head {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
    }
    .strip {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .step {
      padding: 4px 12px;
      border-radius: 999px;
      background: var(--color-surface-muted);
      font-size: 13px;
    }
    .step.current {
      background: var(--color-primary);
      color: #fff;
      font-weight: 600;
    }
    .terms {
      display: block;
      margin-block-start: 12px;
    }
  `,
})
export class AcademicYearDetailsPage {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly id = input.required<string>();
  protected readonly above = [
    EDUCATION_ABOVE,
    { labelKey: 'education.years.title', link: '/education/academic-years' },
  ];

  protected readonly tone = YEAR_TONE;
  protected readonly lifecycle: YearStatus[] = ['Planned', 'Active', 'Completed', 'Archived'];
  protected readonly canManage = computed(() => this.auth.hasPermission(P.calendarManage));
  /** By the answer of the API: it asks for the permission in the whole organization, not in a branch. */
  protected readonly historyRefused = signal(false);
  protected readonly canViewHistory = computed(
    () => this.auth.permissions().has('audit.view') && !this.historyRefused(),
  );

  /** What the page shows stays while the same year is read again after a change. */
  protected readonly year = Loaded.following(() => this.api.year(this.id()), this.id);

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { field: 'sequence', header: '#', width: '4rem' },
      { field: 'name', header: t('definitions.fields.name'), isTitle: true },
      { field: 'kind', header: t('education.fields.kind'), noWrap: true },
      { field: 'dates', header: t('education.fields.dates') },
      { field: 'status', header: t('definitions.fields.status'), width: '8rem', noWrap: true },
      ...(this.canManage() && this.year.value()?.status !== 'Archived'
        ? [{ field: 'actions', header: t('common.actions'), width: '8rem', numeric: true }]
        : []),
    ];
  });

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history('AcademicYear', this.id(), page, pageSize);

  constructor() {
    focusAfterRemoval(() => this.year.value());
  }

  protected actionsFor(status: YearStatus): ('activate' | 'complete' | 'archive')[] {
    switch (status) {
      case 'Planned':
        return ['activate'];
      case 'Active':
        return ['complete'];
      case 'Completed':
        return ['activate', 'archive'];
      default:
        return [];
    }
  }

  protected async act(
    y: AcademicYearDetails,
    action: 'activate' | 'complete' | 'archive',
  ): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: `education.years.actions.${action}`,
      messageKey: `education.years.confirm.${action}`,
      params: { name: y.nameEn },
      danger: action !== 'activate',
    });
    if (!ok) return;
    this.api.yearAction(y.id, action).subscribe({
      next: () => {
        this.notifications.success('education.years.saved');
        this.year.reload();
      },
      error: (e: ApiError) => this.fail(e),
    });
  }

  protected async edit(y: AcademicYearDetails): Promise<void> {
    const ref = this.dialog.open<YearDialog, YearDialogData, AcademicYearDetails>(YearDialog, {
      data: { year: y, save: (input) => this.api.updateYear(y.id, input, y.version) },
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    if (await firstValueFrom(ref.afterClosed())) {
      this.notifications.success('education.years.saved');
      this.year.reload();
    }
  }

  protected addTerm(y: AcademicYearDetails): Promise<void> {
    return this.openTerm(y, undefined);
  }

  protected editTerm(y: AcademicYearDetails, t: TermItem): Promise<void> {
    return this.openTerm(y, t);
  }

  protected async deleteTerm(t: TermItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'education.terms.delete',
      messageKey: 'education.terms.deleteMessage',
      params: { name: t.nameEn },
      danger: true,
    });
    if (!ok) return;
    this.api.deleteTerm(t).subscribe({
      next: () => {
        this.notifications.success('education.terms.deleted');
        this.year.reload();
      },
      error: (e: ApiError) => this.fail(e),
    });
  }

  private async openTerm(y: AcademicYearDetails, term: TermItem | undefined): Promise<void> {
    const ref = this.dialog.open<TermDialog, TermDialogData, TermItem>(TermDialog, {
      data: {
        term,
        yearStart: y.startDate,
        yearEnd: y.endDate,
        nextSequence: Math.max(0, ...y.terms.map((t) => t.sequence)) + 1,
        save: (input) =>
          term ? this.api.updateTerm(term, input) : this.api.createTerm(y.id, input),
      },
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    if (await firstValueFrom(ref.afterClosed())) {
      this.notifications.success('education.terms.saved');
      this.year.reload();
    }
  }

  private fail(e: ApiError): void {
    const key = inlineApiErrorKey(e);
    if (key) this.notifications.error(key, e.args);
    this.year.reload();
  }
}
