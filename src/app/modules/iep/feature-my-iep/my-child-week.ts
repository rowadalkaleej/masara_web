import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ChildAbovePipe,
  LoadFailed,
  PageHeader,
  listText,
  localText,
  Skeleton,
  TextLangDirective,
  Sentence,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { addDays, dayFrom } from '../data-access/days';
import { GuardianWeek, GuardianWeekDay } from '../data-access/guardian-models';
import { MyChildIepApi } from '../data-access/my-child-iep.api';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe, IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';

/**
 * The approved week of a child, for their guardian: one line for each day with a session, and the rest on a tap. The page is the same
 * when the week is not approved yet and when the guardian is not shown the sessions.
 */
@Component({
  selector: 'app-my-child-week',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    ChildAbovePipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepTextPipe,
    LoadFailed,
    MatButton,
    MatIcon,
    PageHeader,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'iep.myChildWeek.title' | transloco"
      [above]="studentId() | childAbove"
    />
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    } @else if (failed()) {
      <app-load-failed (retry)="again.next()" />
    } @else if (shown(); as w) {
      <section class="card">
        <h2 class="card-title" aria-live="polite">
          {{
            'iep.sessions.week.dates'
              | transloco
                : {
                    start: (w.startDate | appDate | iepIsolated),
                    end: (w.endDate | appDate | iepIsolated),
                  }
          }}
        </h2>
        <div class="turn">
          <button matButton="outlined" type="button" (click)="turn(-7)">
            <mat-icon svgIcon="chevron_left" aria-hidden="true" />
            {{ 'iep.sessions.week.previous' | transloco }}
          </button>
          <button matButton="outlined" type="button" (click)="turn(7)">
            {{ 'iep.sessions.week.next' | transloco }}
            <mat-icon iconPositionEnd svgIcon="chevron_right" aria-hidden="true" />
          </button>
        </div>
        @for (day of w.days; track day.date) {
          <details>
            <summary>
              <span class="day">
                {{ day.date | iepDay: 'dayAndMonth' }}
                @if (day.date === w.today) {
                  ({{ 'iep.today.title' | transloco }})
                }
              </span>
              <span
                ><bdi>{{ servicesOf(day) }}</bdi></span
              >
              @for (s of day.sessions; track $index) {
                @if (s.movedFrom; as from) {
                  <span class="moved"
                    ><app-sentence
                      key="iep.myChildWeek.movedFrom"
                      [params]="{
                        service: (s.service | iepText | iepIsolated),
                        day: (from | iepDay: 'dayAndMonth' | iepIsolated),
                      }"
                  /></span>
                }
              }
            </summary>
            @for (s of day.sessions; track $index) {
              <div class="session">
                <strong
                  ><bdi>{{ s.service | iepText }}</bdi></strong
                >
                <span
                  >{{ 'iep.classSchedule.teacher' | transloco }}:
                  <bdi>{{ s.teacher | iepPerson }}</bdi></span
                >
                <span>{{ s.minutes | iepMinutes }}</span>
                @if (s.room) {
                  <span
                    >{{ 'iep.classSchedule.room' | transloco }}: <bdi>{{ s.room }}</bdi></span
                  >
                }
              </div>
            }
          </details>
        } @empty {
          <p>{{ 'iep.myChildWeek.empty' | transloco }}</p>
        }
      </section>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    p {
      margin: 0;
    }
    .turn {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-end: 12px;
    }
    .turn mat-icon:dir(rtl) {
      transform: scaleX(-1);
    }
    details {
      border-block-start: 1px solid var(--color-border);
      overflow-wrap: anywhere;
    }
    summary {
      min-block-size: 44px;
      padding-block: 12px;
      cursor: pointer;
    }
    .day {
      margin-inline-end: 12px;
      font-weight: 700;
    }
    .moved {
      display: block;
      color: var(--color-text-secondary);
    }
    .session {
      display: grid;
      padding-block-end: 12px;
    }
  `,
})
export class MyChildWeek {
  private readonly api = inject(MyChildIepApi);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  readonly studentId = input.required<string>();
  /** `?week=`: any day of it. Without one it is that of today. */
  readonly week = input<string>();

  private readonly address = computed(() => ({
    studentId: this.studentId(),
    week: dayFrom(this.week()),
  }));
  /** The last one stays while another one is read. */
  protected readonly shown = signal<GuardianWeek | null>(null);
  protected readonly failed = signal(false);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();

  constructor() {
    merge(toObservable(this.address), this.again)
      .pipe(
        switchMap(() => {
          const { studentId, week } = this.address();
          this.failed.set(false);
          this.error.set(null);
          return this.api.week(studentId, week).pipe(
            catchError((e: ApiError) => {
              this.shown.set(null);
              if (e.status === 404) this.error.set('iep.myIep.notFound');
              else this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((week) => this.shown.set(week));
  }

  /** Each once, also when the child has a service twice on a day. */
  protected servicesOf(day: GuardianWeekDay): string {
    const lang = this.language.code();
    return listText([...new Set(day.sessions.map((s) => localText(lang, s.service)))], lang);
  }

  protected turn(days: number): void {
    const from = dayFrom(this.week()) ?? this.shown()!.startDate;
    void this.router.navigate([], { queryParams: { week: addDays(from, days) } });
  }
}
