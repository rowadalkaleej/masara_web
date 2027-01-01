import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { MySessionsStore } from '../data-access/my-sessions.store';
import { IepSession, MyStudentSessions } from '../data-access/session-models';
import { TodayStore } from '../data-access/today.store';
import { schoolToday } from '../feature-iep/day-field';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import { openBoard } from '../feature-session/just-started';
import { RunningNow } from '../feature-today/running-now';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { SessionLink } from '../ui/session-link';
import { IepSessionNamePipe, InPlaceOf } from '../ui/session-text';
import { countText } from '../ui/setting-text';
import { StartRefusalAlert } from '../ui/start-refusal';
import { SessionsNeedingAction } from './sessions-needing-action';

/**
 * For a care team member: first the sessions that wait for them, and then the students with whom they have sessions, how many of these
 * have no day, and the next ones, each with its start. Each student leads to the sessions on the page of the IEP. While they run a session,
 * that one fills the page.
 */
@Component({
  selector: 'app-my-sessions',
  providers: [MySessionsStore, TodayStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    IepDayPipe,
    IepMinutesPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    InPlaceOf,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    PageHeader,
    RunningNow,
    SessionLink,
    SessionsNeedingAction,
    StartRefusalAlert,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (todayStore.running(); as running) {
      <app-running-now [running]="running" />
    } @else {
      <app-page-header [title]="'iep.mySessions.title' | transloco">
        <a actions matButton="outlined" routerLink="/iep/my-week">{{
          'iep.myWeek.title' | transloco
        }}</a>
      </app-page-header>
      <app-sessions-needing-action />
      @if (refusalAbove(); as e) {
        <app-start-refusal class="above" [refusal]="e" />
      }
      @if (students(); as list) {
        @for (s of list; track s.iepId) {
          <section class="card">
            <h2 class="card-title">
              <a [routerLink]="['/iep/ieps', s.iepId]" [fragment]="sessionsTitle">
                <bdi>{{ s.student | iepStudentName }}</bdi>
              </a>
            </h2>
            <p>
              <app-sentence [text]="sessionsOf(s)" />&ngsp;
              @if (s.withoutDay) {
                · {{ 'iep.mySessions.withoutDay' | transloco: { n: s.withoutDay } }}
              }
            </p>
            @let days = daysOf(s);
            @for (part of days; track part.key) {
              @if (part.sessions.length) {
                <h3>{{ 'iep.mySessions.' + part.key | transloco }}</h3>
                @if (part.key === 'earlier') {
                  <p class="muted">{{ 'iep.mySessions.earlierHint' | transloco }}</p>
                }
                <ul>
                  @for (one of part.sessions; track one.id) {
                    <li>
                      @if (one.plannedDate; as day) {
                        <strong>
                          {{ day | iepDay: 'dayOfWeek' }}
                          <bdi>{{ day | appDate }}</bdi>
                        </strong>
                      }
                      <span
                        ><bdi>{{ one.service | localName }}</bdi></span
                      >
                      <span class="muted">
                        <app-session-link [session]="one" />
                        · {{ one.minutes | iepMinutes }}
                      </span>
                      <app-in-place-of [session]="one" />
                      <span class="ways">
                        @for (way of waysOf(one); track way.key) {
                          <button
                            class="start"
                            [matButton]="way.alreadyHeld ? 'text' : 'outlined'"
                            type="button"
                            [appWaits]="!!todayStore.sending()"
                            (click)="start(one, way.alreadyHeld)"
                          >
                            {{ way.key | transloco }}
                            <span class="cdk-visually-hidden"
                              >{{ s.student | iepStudentName }}, {{ one.service | localName }},
                              {{ one | iepSessionName }}</span
                            >
                          </button>
                        }
                      </span>
                      @if (todayStore.refusal()?.id === one.id) {
                        <app-start-refusal [refusal]="todayStore.refusal()!" />
                      }
                    </li>
                  }
                </ul>
              }
            }
            @if (s.withDay > s.next.length) {
              <p class="muted">
                {{ 'iep.mySessions.moreOnIep' | transloco: { n: s.withDay - s.next.length } }}
              </p>
            }
          </section>
        } @empty {
          <section class="card">
            <p>{{ 'iep.mySessions.empty' | transloco }}</p>
            <p class="muted">{{ 'iep.mySessions.emptyHint' | transloco }}</p>
          </section>
        }
      }
      @if (pages.failed()) {
        <app-load-failed (retry)="pages.retry()" />
      } @else if (!students()) {
        <app-skeleton kind="list" />
      } @else if (pages.hasMore()) {
        <button class="more" matButton="outlined" type="button" (click)="pages.more()">
          {{ 'iep.mySessions.more' | transloco }}
        </button>
      }
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      h2 {
        overflow-wrap: anywhere;
      }
      h3 {
        margin-block: 12px 8px;
      }
      ul {
        display: grid;
        list-style: none;
        margin: 0 0 8px;
        padding: 0;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        padding-block: 8px;
        border-block-start: 1px solid var(--color-border);
      }
      .card > :last-child {
        margin-block-end: 0;
      }
      .more {
        margin-block-start: 16px;
      }
      /* For a thumb. */
      .ways {
        --mat-button-outlined-container-height: 44px;
        --mat-button-text-container-height: 44px;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        margin-inline-start: auto;
      }
      .ways:empty {
        display: none;
      }
      app-start-refusal {
        inline-size: 100%;
      }
      .above {
        margin-block-end: 16px;
      }
    `,
  ],
})
export class MySessions {
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly today = schoolToday();
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(MySessionsStore);
  protected readonly todayStore = inject(TodayStore);
  private readonly runningNow = viewChild(RunningNow);

  protected readonly sessionsTitle = SESSIONS_TITLE;
  protected readonly pages = this.store.students;
  protected readonly students = this.pages.items;
  /** The session is no longer among those below that would say it. */
  protected readonly refusalAbove = computed(() => {
    const refusal = this.todayStore.refusal();
    const isBelow = this.students()?.some((s) =>
      this.daysOf(s).some((part) => part.sessions.some(({ id }) => id === refusal?.id)),
    );
    return isBelow ? null : refusal;
  });

  constructor() {
    effect(() => {
      if (this.todayStore.outdated()) untracked(() => this.store.readAgain());
    });
  }

  /**
   * Those from today on, apart from them the earlier ones that are still Planned, and the next one without a day of each service. What
   * waits for the caller stands above.
   */
  protected daysOf({
    next,
    nextWithoutDay,
  }: MyStudentSessions): { key: string; sessions: IepSession[] }[] {
    const today = this.today();
    return [
      { key: 'next', sessions: next.filter((s) => s.plannedDate! >= today) },
      { key: 'earlier', sessions: next.filter((s) => s.plannedDate! < today) },
      { key: 'nextWithoutDay', sessions: nextWithoutDay },
    ];
  }

  protected sessionsOf({ sessions }: MyStudentSessions): string {
    return countText('iep.mySessions.sessions', sessions, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }

  protected waysOf(one: IepSession): { key: string; alreadyHeld: boolean }[] {
    return [
      ...(one.canStart ? [{ key: 'iep.record.start', alreadyHeld: false }] : []),
      ...(one.canEnterAsHeld ? [{ key: 'iep.record.alreadyHeld', alreadyHeld: true }] : []),
    ];
  }

  /** One that runs fills the page. One that was held already opens its board at once. */
  protected async start(session: IepSession, alreadyHeld: boolean): Promise<void> {
    const started = await this.todayStore.start(session, alreadyHeld);
    if (started?.runningSince) {
      afterNextRender(() => this.runningNow()?.focus(), { injector: this.injector });
    } else if (started) {
      openBoard(this.router, started.id, null);
    }
  }
}
