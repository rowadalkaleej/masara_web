import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, LocalNamePipe, PageHeader } from '@shared';
import { MySessionsStore } from '../data-access/my-sessions.store';
import { IepSession, MyStudentSessions } from '../data-access/session-models';
import { schoolToday } from '../feature-iep/day-field';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import { JUST_STARTED } from '../feature-session/just-started';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { SessionLink } from '../ui/session-link';
import { IepSessionNamePipe } from '../ui/session-text';
import { countText } from '../ui/setting-text';
import { SessionsNeedingAction } from './sessions-needing-action';

/**
 * For a care team member: first the sessions that wait for them, and then the students with whom they have sessions, how many of these
 * have no day, and the next ones, each with its start. Each student leads to the sessions on the page of the IEP.
 */
@Component({
  selector: 'app-my-sessions',
  providers: [MySessionsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    PageHeader,
    SessionLink,
    SessionsNeedingAction,
  ],
  template: `
    <app-page-header [title]="'iep.mySessions.title' | transloco" />
    <app-sessions-needing-action />
    @if (refusalAbove(); as e) {
      <div class="alert alert-danger" role="alert">{{ e.key | transloco }}</div>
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
            {{ sessionsOf(s) }}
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
                    <span>{{ one.service | localName }}</span>
                    <span class="muted">
                      <app-session-link [session]="one" />
                      · {{ one.minutes | iepMinutes }}
                    </span>
                    @if (one.substitute) {
                      <span>{{
                        'iep.sessions.inPlaceOf'
                          | transloco: { name: (one.provider | iepPerson | iepIsolated) }
                      }}</span>
                    }
                    @if (one.canStart) {
                      <button
                        class="start"
                        matButton="outlined"
                        type="button"
                        [disabled]="!!store.starting()"
                        (click)="start(one)"
                      >
                        {{ 'iep.record.start' | transloco }}
                        <span class="cdk-visually-hidden"
                          >{{ s.student | iepStudentName }}, {{ one.service | localName }},
                          {{ one | iepSessionName }}</span
                        >
                      </button>
                    }
                    @if (store.refusal()?.id === one.id) {
                      <div class="alert alert-danger" role="alert">
                        {{ store.refusal()!.key | transloco }}
                      </div>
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
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else if (pages.hasMore()) {
      <button class="more" matButton="outlined" type="button" (click)="pages.more()">
        {{ 'iep.mySessions.more' | transloco }}
      </button>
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
      .start {
        --mat-button-outlined-container-height: 44px;
        margin-inline-start: auto;
      }
      .alert {
        inline-size: 100%;
        margin: 0;
      }
    `,
  ],
})
export class MySessions {
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly today = schoolToday();
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(MySessionsStore);

  protected readonly sessionsTitle = SESSIONS_TITLE;
  protected readonly pages = this.store.students;
  protected readonly students = this.pages.items;
  /** The session is no longer among those below that would say it. */
  protected readonly refusalAbove = computed(() => {
    const refusal = this.store.refusal();
    const isBelow = this.students()?.some((s) =>
      this.daysOf(s).some((part) => part.sessions.some(({ id }) => id === refusal?.id)),
    );
    return isBelow ? null : refusal;
  });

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

  /** Opens the board at once. */
  protected start(session: IepSession): void {
    this.store.start(session, () => {
      void this.router.navigate(['/iep/sessions', session.id], { state: JUST_STARTED });
    });
  }
}
