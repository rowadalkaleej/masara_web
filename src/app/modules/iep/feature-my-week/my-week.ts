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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  TextLangDirective,
  Sentence,
  LocalPairPipe,
} from '@shared';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { addDays, dayFrom } from '../data-access/days';
import { IepApi } from '../data-access/iep.api';
import { MyWeekDay, MyWeekSession, MyWeek as Week } from '../data-access/today-models';
import { schoolToday } from '../feature-iep/day-field';
import { boardOf } from '../feature-session/just-started';
import { IepDayPipe } from '../ui/day-text';
import { groupMark, sentenceNames } from '../ui/group-text';
import { IEP_STYLES, IepIsolatedPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { SessionStatusTag } from '../ui/session-text';

/** The caller's own sessions of one school week, day by day. The week is in the address, and the messages about the Class Schedule lead here. */
@Component({
  selector: 'app-my-week',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LocalPairPipe,
    AppDatePipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatTooltip,
    PageHeader,
    RouterLink,
    SessionStatusTag,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header [title]="'iep.myWeek.title' | transloco" />
    @if (failed()) {
      <app-load-failed (retry)="load()" />
    } @else if (shown(); as week) {
      <section class="card">
        @if (week.startDate && week.endDate) {
          <div class="title">
            <h2 class="card-title" aria-live="polite">
              {{
                'iep.sessions.week.dates'
                  | transloco
                    : {
                        start: (week.startDate | appDate | iepIsolated),
                        end: (week.endDate | appDate | iepIsolated),
                      }
              }}
            </h2>
            <div class="turn">
              <button matButton="outlined" type="button" (click)="turn(-1)">
                <mat-icon svgIcon="chevron_left" aria-hidden="true" />
                {{ 'iep.sessions.week.previous' | transloco }}
              </button>
              <button
                matButton="outlined"
                type="button"
                disabledInteractive
                [disabled]="!asked()"
                [matTooltip]="asked() ? '' : ('iep.sessions.week.isNow' | transloco)"
                (click)="go(null)"
              >
                {{ 'iep.sessions.week.now' | transloco }}
              </button>
              <button matButton="outlined" type="button" (click)="turn(1)">
                {{ 'iep.sessions.week.next' | transloco }}
                <mat-icon iconPositionEnd svgIcon="chevron_right" aria-hidden="true" />
              </button>
            </div>
          </div>
          <ol class="days" [style.--days]="week.days.length">
            @for (day of week.days; track day.date) {
              <li class="day" [class.today]="day.date === week.today">
                <h3 [attr.aria-current]="day.date === week.today ? 'date' : null">
                  {{ day.date | iepDay: 'dayAndMonth' }}
                  @if (day.date === week.today) {
                    · {{ 'iep.today.title' | transloco }}
                  }
                </h3>
                @if (day.dayOffNameAr) {
                  <p class="muted">
                    {{ 'iep.sessions.week.dayOff' | transloco }}:
                    <bdi>{{ day | localPair: 'dayOff' }}</bdi>
                  </p>
                } @else if (!day.isSchoolDay) {
                  <p class="muted">{{ 'iep.sessions.week.noSchool' | transloco }}</p>
                }
                @if (day.sessions.length) {
                  <ul>
                    @for (one of day.sessions; track one.session.id) {
                      <li class="session">
                        <span class="position">{{ one.position }}</span>
                        <div class="what">
                          @let page = pageOf(one);
                          <a [routerLink]="page.link" [queryParams]="page.queryParams">
                            <bdi>{{ one.student | iepStudentName }}</bdi>
                          </a>
                          <span
                            ><bdi>{{ one.session.service | localName }}</bdi></span
                          >
                          @if (one.groupId) {
                            <span class="muted"><app-sentence [text]="groupOf(one, day)" /></span>
                          }
                          <bdi class="muted">{{
                            one.room?.name ?? ('iep.classSchedule.noRoom' | transloco)
                          }}</bdi>
                          <app-session-status [status]="one.session.status" />
                        </div>
                      </li>
                    }
                  </ul>
                } @else if (day.isSchoolDay && !day.dayOffNameAr) {
                  <p class="muted">{{ 'iep.sessions.week.none' | transloco }}</p>
                }
              </li>
            }
          </ol>
        } @else {
          <p>{{ 'iep.mySessions.empty' | transloco }}</p>
          <p class="muted">{{ 'iep.mySessions.emptyHint' | transloco }}</p>
        }
      </section>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      ol,
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .turn {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .turn mat-icon:dir(rtl) {
        transform: scaleX(-1);
      }
      .day {
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      .today h3 {
        color: var(--color-primary);
      }
      .session {
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding-block: 8px;
      }
      .position {
        flex: none;
        min-inline-size: 1.5rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .what {
        display: grid;
        justify-items: start;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      .what a {
        font-weight: 500;
      }
      .what app-session-status {
        margin-block-start: 4px;
      }
      /* Beside each other where there is room, as on the page of the IEP. */
      @media (min-width: 1200px) {
        .days {
          display: grid;
          grid-template-columns: repeat(var(--days), minmax(0, 1fr));
          gap: 16px;
        }
      }
      /* A finger needs more room than the line of a text. */
      @media (max-width: 760px) {
        .what a {
          min-block-size: 44px;
          align-content: center;
        }
      }
    `,
  ],
})
export class MyWeek {
  private readonly api = inject(IepApi);
  private readonly context = inject(BranchContextService);
  private readonly router = inject(Router);
  private readonly mark = groupMark(sentenceNames);
  private readonly today = schoolToday();

  /** `?week=`: any day of it. Without one it is that of today. */
  readonly week = input<string>();

  protected readonly asked = computed(() => dayFrom(this.week()));
  /** The last one stays while another one is read. */
  protected readonly shown = signal<Week | null>(null);
  protected readonly failed = signal(false);
  private readonly read = new Subject<string | null>();

  constructor() {
    this.read
      .pipe(
        switchMap((day) => this.api.myWeek(day).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((week) => {
        this.failed.set(!week);
        this.shown.set(week);
      });
    effect(() => {
      this.asked();
      // The days off are those of the branch.
      this.context.activeBranchId();
      untracked(() => this.load());
    });
  }

  /** One that is recorded opens on the board of its group. Whatever else can become of it is on its own page. */
  protected pageOf({ session, groupId }: MyWeekSession): ReturnType<typeof boardOf> {
    return boardOf(session.id, session.canRecord ? groupId : null);
  }

  /** With whom it is in a group. */
  protected groupOf(one: MyWeekSession, { sessions }: MyWeekDay): string {
    const others = sessions.filter((s) => s !== one && s.groupId === one.groupId);
    return this.mark(others.map(({ student }) => student));
  }

  protected load(): void {
    this.failed.set(false);
    this.read.next(this.asked());
  }

  /** By the address, so that a second tap counts before the first week is there. */
  protected turn(by: 1 | -1): void {
    this.go(addDays(this.asked() ?? this.shown()?.startDate ?? this.today(), 7 * by));
  }

  protected go(week: string | null): void {
    void this.router.navigate([], { queryParams: { week } });
  }
}
