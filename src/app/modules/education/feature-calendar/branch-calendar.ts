import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, AuthService, BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  EmptyState,
  LocalNamePipe,
  PageHeader,
  Tag,
  inlineApiErrorKey,
} from '@shared';
import { catchError, combineLatest, firstValueFrom, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { BranchCalendar, BranchCalendarYear, TermItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import { TermDialog, TermDialogData } from '../ui/calendar-dialogs';
import { TermTimeline } from '../ui/term-timeline';
import { YEAR_TONE } from './academic-years';

/**
 * The active branch's calendar (FR-EDU-002…004): each company year with the branch's status and the effective
 * terms. Start, close, reopen and "Close current and start" (D4); branch terms when the setting allows (D5).
 */
@Component({
  selector: 'app-branch-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    EmptyState,
    Tag,
    LocalNamePipe,
    TermTimeline,
    MatButton,
    MatIconButton,
    MatIcon,
  ],
  template: `
    <app-page-header
      [title]="'education.branchCalendar.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ''"
    />
    @if (!branch()) {
      <app-empty-state [title]="'education.branchCalendar.noBranch' | transloco" />
    } @else if (calendar(); as c) {
      @for (y of c.years; track y.academicYearId) {
        <section class="card year">
          <div class="head">
            <div>
              <h2 class="card-title">{{ y | localName }}</h2>
              <span class="muted" dir="ltr">{{ y.startDate }} → {{ y.endDate }}</span>
            </div>
            <div class="tags">
              <app-tag [tone]="tone[y.yearStatus]">{{
                'education.branchCalendar.company'
                  | transloco: { status: ('education.status.' + y.yearStatus | transloco) }
              }}</app-tag>
              <app-tag [tone]="tone[y.branchStatus]">{{
                'education.status.' + y.branchStatus | transloco
              }}</app-tag>
              @if (y.usesOwnTerms) {
                <app-tag tone="gold">{{ 'education.branchCalendar.ownTerms' | transloco }}</app-tag>
              }
            </div>
            @if (canManage()) {
              <div class="actions">
                @if (y.branchStatus === 'Planned' && y.yearStatus === 'Active') {
                  <button matButton="filled" type="button" (click)="start(c, y)">
                    {{ 'education.branchCalendar.start' | transloco }}
                  </button>
                }
                @if (y.branchStatus === 'Current') {
                  <button matButton="outlined" type="button" (click)="close(y)">
                    {{ 'education.branchCalendar.close' | transloco }}
                  </button>
                }
                @if (y.branchStatus === 'Closed') {
                  <button matButton="outlined" type="button" (click)="reopen(y)">
                    {{ 'education.branchCalendar.reopen' | transloco }}
                  </button>
                }
                @if (c.branchTermsAllowed && y.branchStatus !== 'Closed') {
                  <button matButton type="button" (click)="addTerm(y)">
                    <mat-icon svgIcon="add" /> {{ 'education.branchCalendar.addTerm' | transloco }}
                  </button>
                }
              </div>
            }
          </div>
          <app-term-timeline [start]="y.startDate" [end]="y.endDate" [terms]="y.terms" />
          @if (y.usesOwnTerms) {
            <ul class="terms">
              @for (t of y.terms; track t.id) {
                <li>
                  {{ t.sequence }}. {{ t | localName }}
                  <span dir="ltr" class="muted">{{ t.startDate }} → {{ t.endDate }}</span>
                  @if (canManage() && t.branchId) {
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
                </li>
              }
            </ul>
          }
        </section>
      } @empty {
        <app-empty-state [title]="'education.years.empty' | transloco" />
      }
    }
  `,
  styles: `
    .year {
      display: grid;
      gap: 12px;
    }
    .head {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
    }
    .tags,
    .actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }
    .terms {
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class BranchCalendarPage {
  private readonly api = inject(EducationApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  protected readonly tone = YEAR_TONE;
  protected readonly branch = this.context.activeBranch;
  private readonly reload = signal(0);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.calendarManageBranch));

  protected readonly calendar = toSignal(
    combineLatest([toObservable(this.context.activeBranchId), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        id ? this.api.branchCalendar(id).pipe(catchError(() => of(null))) : of(null),
      ),
    ),
    { initialValue: null as BranchCalendar | null },
  );

  protected async start(c: BranchCalendar, y: BranchCalendarYear): Promise<void> {
    const current = c.years.find((x) => x.branchStatus === 'Current');
    const ok = await this.confirm.ask(
      current
        ? {
            titleKey: 'education.branchCalendar.closeAndStart',
            messageKey: 'education.branchCalendar.closeAndStartMessage',
            params: { current: current.nameEn, next: y.nameEn },
            danger: true,
          }
        : {
            titleKey: 'education.branchCalendar.start',
            messageKey: 'education.branchCalendar.startMessage',
            params: { name: y.nameEn },
          },
    );
    if (ok) this.run(this.api.branchYear(c.branchId, y.academicYearId, 'start', !!current));
  }

  protected async close(y: BranchCalendarYear): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'education.branchCalendar.close',
      messageKey: 'education.branchCalendar.closeMessage',
      params: { name: y.nameEn },
      danger: true,
    });
    if (ok)
      this.run(this.api.branchYear(this.context.activeBranchId()!, y.academicYearId, 'close'));
  }

  protected reopen(y: BranchCalendarYear): void {
    this.run(this.api.branchYear(this.context.activeBranchId()!, y.academicYearId, 'reopen'));
  }

  protected addTerm(y: BranchCalendarYear): Promise<void> {
    return this.openTerm(y);
  }

  protected editTerm(y: BranchCalendarYear, t: TermItem): Promise<void> {
    return this.openTerm(y, t);
  }

  protected async deleteTerm(t: TermItem): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'education.terms.delete',
      messageKey: 'education.terms.deleteMessage',
      params: { name: t.nameEn },
      danger: true,
    });
    if (ok) this.run(this.api.deleteTerm(t));
  }

  private async openTerm(y: BranchCalendarYear, term?: TermItem): Promise<void> {
    const branchId = this.context.activeBranchId()!;
    const ref = this.dialog.open<TermDialog, TermDialogData, TermItem>(TermDialog, {
      data: {
        term,
        yearStart: y.startDate,
        yearEnd: y.endDate,
        nextSequence: Math.max(0, ...y.terms.filter((t) => t.branchId).map((t) => t.sequence)) + 1,
        save: (input) =>
          term
            ? this.api.updateTerm(term, input)
            : this.api.createTerm(y.academicYearId, input, branchId),
      },
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
    });
    if (await firstValueFrom(ref.afterClosed())) {
      this.notifications.success('education.terms.saved');
      this.reload.update((n) => n + 1);
    }
  }

  private run(request: import('rxjs').Observable<unknown>): void {
    request.subscribe({
      next: () => {
        this.notifications.success('education.branchCalendar.saved');
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key, e.args);
      },
    });
  }
}
