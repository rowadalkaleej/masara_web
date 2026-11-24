import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AuditTable,
  ConfirmService,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  Tag,
  TagTone,
  inlineApiErrorKey,
} from '@shared';
import { catchError, combineLatest, firstValueFrom, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { AcademicYearDetails, AcademicYearItem, TermItem, YearStatus } from '../data-access/models';
import { P } from '../data-access/permissions';
import { TermDialog, TermDialogData, YearDialog, YearDialogData } from '../ui/calendar-dialogs';
import { TermTimeline } from '../ui/term-timeline';

export const YEAR_TONE: Record<string, TagTone> = {
  Planned: 'neutral',
  Active: 'success',
  Completed: 'primary',
  Archived: 'neutral',
  Current: 'success',
  Closed: 'primary',
};

/** Company academic years (FR-EDU-001): list with lifecycle states and how many branches run each. */
@Component({
  selector: 'app-academic-years',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    Tag,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatSlideToggle,
  ],
  template: `
    <app-page-header
      [title]="'education.years.title' | transloco"
      [subtitle]="'education.years.subtitle' | transloco"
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
    <div class="card list">
      @for (y of years(); track y.id) {
        <a class="row" [routerLink]="y.id">
          <strong>{{ y | localName }}</strong>
          <span class="muted" dir="ltr">{{ y.startDate }} → {{ y.endDate }}</span>
          <app-tag [tone]="tone[y.status]">{{
            'education.status.' + y.status | transloco
          }}</app-tag>
          <span class="muted">{{
            'education.years.branchCounts'
              | transloco: { current: y.branchesCurrent, closed: y.branchesClosed }
          }}</span>
        </a>
      } @empty {
        <app-empty-state [title]="'education.years.empty' | transloco" />
      }
    </div>
  `,
  styles: `
    .list {
      padding: 0;
    }
    .row {
      display: grid;
      grid-template-columns: 2fr 2fr auto 2fr;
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

  protected readonly tone = YEAR_TONE;
  protected readonly archived = signal(false);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.calendarManage));
  protected readonly years = toSignal(
    toObservable(this.archived).pipe(
      switchMap((a) => this.api.years(a).pipe(catchError(() => of<AcademicYearItem[]>([])))),
    ),
    { initialValue: [] as AcademicYearItem[] },
  );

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

/** One academic year: dates, lifecycle actions, the term timeline and editor, and the branches running it. */
@Component({
  selector: 'app-academic-year-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    Tag,
    LocalNamePipe,
    TermTimeline,
    AuditTable,
    MatButton,
    MatIconButton,
    MatIcon,
  ],
  template: `
    @if (year(); as y) {
      <app-page-header [title]="y | localName" [subtitle]="y.startDate + ' → ' + y.endDate">
        <div actions class="actions">
          @if (canManage()) {
            @if (y.status !== 'Archived') {
              <button matButton="outlined" type="button" (click)="edit(y)">
                <mat-icon svgIcon="edit" /> {{ 'definitions.actions.edit' | transloco }}
              </button>
            }
            @for (a of actionsFor(y.status); track a) {
              <button matButton="filled" type="button" (click)="act(y, a)">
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
            <button matButton="filled" type="button" (click)="addTerm(y)">
              <mat-icon svgIcon="add" /> {{ 'education.terms.new' | transloco }}
            </button>
          }
        </div>
        <app-term-timeline [start]="y.startDate" [end]="y.endDate" [terms]="y.terms" />
        <table class="terms">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'definitions.fields.name' | transloco }}</th>
              <th>{{ 'education.fields.kind' | transloco }}</th>
              <th>{{ 'education.fields.dates' | transloco }}</th>
              <th>{{ 'definitions.fields.status' | transloco }}</th>
              <th>
                <span class="sr-only">{{ 'common.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (t of y.terms; track t.id) {
              <tr>
                <td>{{ t.sequence }}</td>
                <td>{{ t | localName }}</td>
                <td>{{ 'education.terms.kinds.' + t.kind | transloco }}</td>
                <td dir="ltr">{{ t.startDate }} → {{ t.endDate }}</td>
                <td>
                  <app-tag [tone]="tone[t.status] ?? 'neutral'">{{
                    'education.status.' + t.status | transloco
                  }}</app-tag>
                </td>
                <td>
                  @if (canManage() && y.status !== 'Archived') {
                    <button
                      matIconButton
                      type="button"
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
                      (click)="deleteTerm(t)"
                      [attr.aria-label]="
                        ('definitions.actions.delete' | transloco) + ' ' + (t | localName)
                      "
                    >
                      <mat-icon svgIcon="delete" />
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="muted">{{ 'education.terms.empty' | transloco }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
      <section class="card">
        <h2 class="card-title">{{ 'education.years.branches' | transloco }}</h2>
        <ul class="branches">
          @for (b of y.branches; track b.branchId) {
            <li>
              {{ branchName(b.branchId) }}
              <app-tag [tone]="tone[b.status]">{{
                'education.status.' + b.status | transloco
              }}</app-tag>
            </li>
          } @empty {
            <li class="muted">{{ 'education.years.noBranches' | transloco }}</li>
          }
        </ul>
      </section>
      @if (canViewHistory()) {
        <section class="card">
          <h2 class="card-title">{{ 'audit.history' | transloco }}</h2>
          <app-audit-table [load]="history" />
        </section>
      }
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
      inline-size: 100%;
      border-collapse: collapse;
      margin-block-start: 12px;
    }
    .terms th,
    .terms td {
      text-align: start;
      padding: 6px 8px;
      border-block-end: 1px solid var(--color-border);
      font-size: 13px;
    }
    .branches {
      margin: 0;
      padding-inline-start: 1.25rem;
      display: grid;
      gap: 6px;
    }
    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class AcademicYearDetailsPage {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly branches = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  readonly id = input.required<string>();
  private readonly reload = signal(0);

  protected readonly tone = YEAR_TONE;
  protected readonly lifecycle: YearStatus[] = ['Planned', 'Active', 'Completed', 'Archived'];
  protected readonly canManage = computed(() => this.auth.hasPermission(P.calendarManage));
  protected readonly canViewHistory = computed(() => this.auth.permissions().has('audit.view'));

  protected readonly year = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) => this.api.year(id).pipe(catchError(() => of(null)))),
    ),
    { initialValue: null },
  );

  protected readonly history = (page: number, pageSize: number) =>
    this.api.history('AcademicYear', this.id(), page, pageSize);

  protected actionsFor(status: YearStatus): ('activate' | 'complete' | 'archive')[] {
    switch (status) {
      case 'Planned':
        return ['activate'];
      case 'Active':
        return ['complete'];
      case 'Completed':
        return ['archive'];
      default:
        return [];
    }
  }

  protected branchName(id: string): string {
    const b = this.branches.branches().find((x) => x.id === id);
    return b
      ? `${b.code} · ${document.documentElement.lang === 'ar' ? b.nameAr : b.nameEn}`
      : id.slice(0, 8);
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
        this.reload.update((n) => n + 1);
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
      this.reload.update((n) => n + 1);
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
        this.reload.update((n) => n + 1);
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
      this.reload.update((n) => n + 1);
    }
  }

  private fail(e: ApiError): void {
    const key = inlineApiErrorKey(e);
    if (key) this.notifications.error(key, e.args);
    this.reload.update((n) => n + 1);
  }
}
