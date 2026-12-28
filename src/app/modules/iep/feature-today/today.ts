import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, LocalNamePipe } from '@shared';
import { blockedOf } from '../data-access/start-refusal';
import { TodaySession } from '../data-access/today-models';
import { TodayStore } from '../data-access/today.store';
import { PartDialog } from '../feature-iep/iep-dialog';
import { FROM_TODAY } from '../feature-session/just-started';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepStudentNamePipe, isolated } from '../ui/iep-ui';
import { SessionStatusTag } from '../ui/session-text';
import { RunningNow } from './running-now';
import { TodaySheet, TodaySheetResult } from './today-sheet';

const TEACHER_BUSY = 'iep.sessions.teacher_busy';
const rowId = (id: string): string => `today-${id}`;
/** The student or the Room, and not only the caller. The API puts these last. */
const isBusy = ({ blockedBy }: TodaySession): boolean =>
  blockedBy.some((code) => code !== TEACHER_BUSY);

/**
 * The Today list of the caller: only names, in the order of the API. A tap has the rest. While they run a session, that one takes the whole
 * place instead. The home page has this too, so it reads its day by itself.
 */
@Component({
  selector: 'app-today',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepCountPipe,
    IepDayPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    RouterLink,
    RunningNow,
    SessionStatusTag,
    TranslocoPipe,
  ],
  providers: [TodayStore],
  template: `
    @if (running(); as r) {
      <app-running-now [running]="r" [from]="fromToday" />
    } @else if (hasList()) {
      @if (store.failed()) {
        <section class="card">
          <h2 class="card-title">{{ 'iep.today.title' | transloco }}</h2>
          <app-load-failed (retry)="store.load()" />
        </section>
      }
      @if (store.day(); as d) {
        @if (d.today) {
          @if (d.leftOpen.length) {
            <div class="alert alert-warning">
              <strong>{{ 'iep.record.leftOpenTooLong.title' | transloco }}</strong>
              @for (open of d.leftOpen; track open.session.id) {
                <a [routerLink]="['/iep/sessions', open.session.id]" [state]="fromToday">
                  <bdi>{{ open.student | iepStudentName }}</bdi> ·
                  {{ open.session.service | localName }}
                </a>
              }
            </div>
          }
          <section class="card">
            <div class="title">
              <h2 #title class="card-title" tabindex="-1">
                {{ d.left | iepCount: 'iep.today.left' }}
              </h2>
              <a matButton routerLink="/iep/my-week">{{ 'iep.myWeek.title' | transloco }}</a>
            </div>
            @for (group of groups(); track group.key) {
              @if (group.key !== 'today') {
                <h3>{{ 'iep.today.' + group.key | transloco }}</h3>
              }
              <ul>
                @for (one of group.sessions; track one.session.id) {
                  <li>
                    <button type="button" [id]="rowId(one.session.id)" (click)="open(one)">
                      <bdi>{{ one.student | iepStudentName }}</bdi>
                      @if (one.session.needsRecording && one.session.plannedDate; as day) {
                        <span class="muted">
                          {{ day | iepDay: 'dayOfWeek' }} <bdi>{{ day | appDate }}</bdi>
                        </span>
                      }
                      @if (group.key === 'busy') {
                        @let reason = reasonOf(one);
                        <span class="muted">{{
                          reason.key | transloco: { room: reason.room }
                        }}</span>
                      }
                    </button>
                  </li>
                }
              </ul>
            }
            @if (d.done.length) {
              <details>
                <summary>{{ 'iep.today.done' | transloco: { n: d.done.length } }}</summary>
                <ul>
                  @for (one of d.done; track one.session.id) {
                    <li class="done">
                      <a [routerLink]="['/iep/sessions', one.session.id]" [state]="fromToday">
                        <bdi>{{ one.student | iepStudentName }}</bdi>
                      </a>
                      <app-session-status [status]="one.session.status" />
                    </li>
                  }
                </ul>
              </details>
            }
          </section>
        } @else if (isPage()) {
          <section class="card">
            <p>{{ 'iep.mySessions.empty' | transloco }}</p>
            <p class="muted">{{ 'iep.mySessions.emptyHint' | transloco }}</p>
          </section>
        }
      } @else if (isPage() && !store.failed()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      .card {
        margin-block-end: 16px;
      }
      .title {
        margin-block-end: 4px;
      }
      p {
        margin: 0 0 8px;
      }
      h3 {
        margin-block: 16px 4px;
        font-size: 13px;
        font-weight: 500;
        color: var(--color-text-secondary);
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        border-block-start: 1px solid var(--color-border);
      }
      /* For a thumb. */
      li button {
        display: grid;
        align-content: center;
        inline-size: 100%;
        min-block-size: 56px;
        padding: 8px 0;
        border: 0;
        background: none;
        font: inherit;
        color: inherit;
        text-align: start;
        overflow-wrap: anywhere;
        cursor: pointer;
      }
      li button > :first-child {
        font-size: 17px;
        line-height: 24px;
        font-weight: 500;
        color: var(--color-primary);
      }
      details {
        margin-block-start: 8px;
        border-block-start: 1px solid var(--color-border);
      }
      summary {
        min-block-size: 48px;
        align-content: center;
        font-weight: 500;
        cursor: pointer;
      }
      .done {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0 12px;
      }
      .done a,
      .alert a {
        display: block;
        min-block-size: 44px;
        align-content: center;
        overflow-wrap: anywhere;
      }
      .alert {
        display: block;
        margin-block: 0 16px;
      }
    `,
  ],
})
export class Today {
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly store = inject(TodayStore);
  private readonly sheet = new PartDialog<TodaySheet, TodaySession, TodaySheetResult>(TodaySheet, {
    width: '28rem',
    maxWidth: 'calc(100vw - 32px)',
  });

  /** Without it only the session that runs is shown. */
  readonly hasList = input(true);
  /** On a page of its own it says that it loads, and that there is nothing. */
  readonly isPage = input(false);
  /** A session runs, and takes the whole place. */
  readonly filled = output<boolean>();
  readonly left = output<number>();
  /** What other lists show of these sessions is out of date. */
  readonly changed = output<void>();

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly runningNow = viewChild(RunningNow);
  protected readonly rowId = rowId;
  protected readonly fromToday = FROM_TODAY;
  protected readonly running = computed(() => this.store.day()?.running ?? null);
  /** The API has them in this order already. */
  protected readonly groups = computed(() => {
    const all = this.store.day()?.sessions ?? [];
    const free = all.filter((one) => !isBusy(one));
    return [
      { key: 'today', sessions: free.filter((one) => !one.session.needsRecording) },
      { key: 'earlier', sessions: free.filter((one) => one.session.needsRecording) },
      { key: 'busy', sessions: all.filter(isBusy) },
    ].filter(({ sessions }) => sessions.length);
  });

  constructor() {
    const isRunning = computed(() => !!this.running());
    effect(() => this.filled.emit(isRunning()));
    const left = computed(() => this.store.day()?.left ?? 0);
    effect(() => this.left.emit(left()));
    effect(() => {
      if (this.store.outdated()) this.changed.emit();
    });
  }

  /** One is enough here. The details have each of them. */
  protected reasonOf({ blockedBy, room }: TodaySession): { key: string; room: string } {
    const { key } = blockedOf(
      blockedBy.find((one) => one !== TEACHER_BUSY)!,
      room,
    );
    return { key, room: room ? isolated(room.name) : '' };
  }

  protected open(one: TodaySession): void {
    this.sheet.open(one, (result) => {
      // It closes with the page too.
      if (this.destroyRef.destroyed) return;
      afterNextRender(() => (result === 'started' ? this.runningNow()?.focus() : this.focus(one)), {
        injector: this.injector,
      });
    });
  }

  /** The line can stand somewhere else by now, or be gone. */
  private focus({ session }: TodaySession): void {
    const line = this.host.nativeElement.querySelector<HTMLElement>(`[id="${rowId(session.id)}"]`);
    (line ?? this.title()?.nativeElement)?.focus();
  }
}
