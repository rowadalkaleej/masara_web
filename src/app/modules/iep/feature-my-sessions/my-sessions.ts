import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, LocalNamePipe, PageHeader } from '@shared';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepSession, MyStudentSessions } from '../data-access/session-models';
import { schoolToday } from '../feature-iep/day-field';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepSessionNamePipe } from '../ui/session-text';
import { countText } from '../ui/setting-text';

const PAGE_SIZE = 20;

/**
 * For a care team member: the students with whom they have sessions, how many of these have no day, and the next ones. Each
 * student leads to the sessions on the page of the IEP. Nothing is changed here.
 */
@Component({
  selector: 'app-my-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    IepDayPipe,
    IepMinutesPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    PageHeader,
  ],
  template: `
    <app-page-header [title]="'iep.mySessions.title' | transloco" />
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
                    <strong>
                      {{ one.plannedDate! | iepDay: 'dayOfWeek' }}
                      <bdi>{{ one.plannedDate | appDate }}</bdi>
                    </strong>
                    <span>{{ one.service | localName }}</span>
                    <span class="muted">
                      {{ one | iepSessionName }} · {{ one.minutes | iepMinutes }}
                    </span>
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
    @if (failed()) {
      <app-load-failed (retry)="read.next(wanted())" />
    } @else if (!students()) {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    } @else if (students()!.length < total()) {
      <button class="more" matButton="outlined" type="button" (click)="read.next(wanted() + 1)">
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
        gap: 0 12px;
        padding-block: 8px;
        border-block-start: 1px solid var(--color-border);
      }
      .card > :last-child {
        margin-block-end: 0;
      }
      .more {
        margin-block-start: 16px;
      }
    `,
  ],
})
export class MySessions {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly today = schoolToday();
  private readonly transloco = inject(TranslocoService);

  protected readonly sessionsTitle = SESSIONS_TITLE;
  /** Null before the first page is there. */
  protected readonly students = signal<readonly MyStudentSessions[] | null>(null);
  protected readonly total = signal(0);
  protected readonly failed = signal(false);
  /** The last page asked for. */
  protected readonly wanted = signal(1);
  protected readonly read = new Subject<number>();

  constructor() {
    this.read
      .pipe(
        switchMap((page) => {
          this.wanted.set(page);
          this.failed.set(false);
          return this.api.mySessions(page, PAGE_SIZE).pipe(
            map((answer) => ({ page, answer })),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((read) => {
        this.failed.set(!read);
        if (!read) return;
        const { page, answer } = read;
        this.total.set(answer.totalCount);
        this.students.update((shown) => {
          if (page === 1 || !shown) return answer.items;
          // A student who came or went since moves the others between the pages.
          const known = new Set(shown.map((s) => s.iepId));
          return [...shown, ...answer.items.filter((s) => !known.has(s.iepId))];
        });
      });
    this.read.next(1);
  }

  /** Those from today on, and apart from them the earlier ones, which are still Planned. */
  protected daysOf({ next }: MyStudentSessions): { key: string; sessions: IepSession[] }[] {
    const today = this.today();
    return [
      { key: 'next', sessions: next.filter((s) => s.plannedDate! >= today) },
      { key: 'earlier', sessions: next.filter((s) => s.plannedDate! < today) },
    ];
  }

  protected sessionsOf({ sessions }: MyStudentSessions): string {
    return countText('iep.mySessions.sessions', sessions, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
  }
}
