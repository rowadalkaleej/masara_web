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
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  LocalNamePipe,
  Skeleton,
  focusAfterRemoval,
  TextLangDirective,
  Sentence,
} from '@shared';
import { blockedOf } from '../data-access/start-refusal';
import { TodayRow } from '../data-access/today-models';
import { TodayStore, rowKey } from '../data-access/today.store';
import { PartDialog } from '../feature-iep/iep-dialog';
import { FROM_TODAY, boardOfAll } from '../feature-session/just-started';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IepStudentNamesPipe, studentNames } from '../ui/group-text';
import { IEP_STYLES, IepStudentNamePipe, isolated } from '../ui/iep-ui';
import { SessionStatusTag } from '../ui/session-text';
import { RunningNow } from './running-now';
import { TodaySheet, TodaySheetResult } from './today-sheet';

const STUDENT_BUSY = 'iep.sessions.student_busy';
const rowId = (row: TodayRow): string => `today-${rowKey(row)}`;
/** A student or the Room, and not only the caller. The API puts these last. */
const busyCode = ({ blockedBy }: TodayRow): string | undefined =>
  blockedBy.find((code) => code === STUDENT_BUSY || code === 'iep.sessions.room_busy');

/**
 * The Today list of the caller: only names, in the order of the API. A group is one row. A tap has the rest. While they run a session or a
 * group, that takes the whole place instead. The home page has this too, so it reads its day by itself.
 */
@Component({
  selector: 'app-today',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepCountPipe,
    IepDayPipe,
    IepStudentNamePipe,
    IepStudentNamesPipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    RouterLink,
    RunningNow,
    SessionStatusTag,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  providers: [TodayStore],
  template: `
    @if (store.running(); as r) {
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
          @let leftOpen = store.leftOpen();
          @if (leftOpen.length) {
            <div class="alert alert-warning">
              <strong>{{ 'iep.record.leftOpenTooLong.title' | transloco }}</strong>
              @for (open of leftOpen; track open.sessions[0].session.id) {
                @let first = open.sessions[0].session;
                @let board = boardOfAll(open);
                <a [routerLink]="board.link" [queryParams]="board.queryParams" [state]="fromToday">
                  <app-sentence [text]="open.sessions | iepStudentNames: 'sentence'" /> ·
                  <bdi>{{
                    open.groupId ? ('iep.group.title' | transloco) : (first.service | localName)
                  }}</bdi>&ngsp;
                </a>
              }
            </div>
          }
          <section class="card">
            <div class="title">
              <h2 #title class="card-title" tabindex="-1" data-after-removal="title">
                {{ d.left | iepCount: 'iep.today.left' }}
              </h2>
              <a matButton routerLink="/iep/my-week">{{ 'iep.myWeek.title' | transloco }}</a>
            </div>
            @for (part of parts(); track part.key) {
              @if (part.key !== 'today') {
                <h3>{{ 'iep.today.' + part.key | transloco }}</h3>
              }
              <ul>
                @for (row of part.rows; track rowIdOf(row)) {
                  @let session = row.sessions[0].session;
                  <li>
                    <button type="button" data-removes [id]="rowIdOf(row)" (click)="open(row)">
                      <app-sentence [text]="row.sessions | iepStudentNames: 'sentence'" />
                      @if (row.groupId) {
                        <span class="muted">{{ 'iep.group.title' | transloco }}</span>
                      }
                      @if (session.needsRecording && session.plannedDate; as day) {
                        <span class="muted">
                          {{ day | iepDay: 'dayOfWeek' }} <bdi>{{ day | appDate }}</bdi>
                        </span>
                      }
                      @if (part.key === 'busy') {
                        @let reason = reasonOf(row);
                        <span class="muted"
                          ><app-sentence [key]="reason.key" [params]="reason.params"
                        /></span>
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
        <app-skeleton kind="list" />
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
  private readonly language = inject(LanguageService);
  protected readonly store = inject(TodayStore);
  private readonly sheet = new PartDialog<TodaySheet, TodayRow, TodaySheetResult>(TodaySheet, {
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
  protected readonly rowIdOf = rowId;
  protected readonly boardOfAll = boardOfAll;
  protected readonly fromToday = FROM_TODAY;
  /** The API has them in this order already. */
  protected readonly parts = computed(() => {
    const all = this.store.day()?.rows ?? [];
    const free = all.filter((row) => !busyCode(row));
    // Those of a group are on one day.
    const isEarlier = ({ sessions }: TodayRow) => sessions[0].session.needsRecording;
    return [
      { key: 'today', rows: free.filter((row) => !isEarlier(row)) },
      { key: 'earlier', rows: free.filter(isEarlier) },
      { key: 'busy', rows: all.filter(busyCode) },
    ].filter(({ rows }) => rows.length);
  });

  constructor() {
    const isRunning = computed(() => !!this.store.running());
    effect(() => this.filled.emit(isRunning()));
    const left = computed(() => this.store.day()?.left ?? 0);
    effect(() => this.left.emit(left()));
    effect(() => {
      if (this.store.outdated()) this.changed.emit();
    });
    // The sheet can close before the list was read again without the row.
    focusAfterRemoval(this.parts);
  }

  /** One is enough here. The details have each of them. */
  protected reasonOf(row: TodayRow): { key: string; params: Record<string, string> } {
    const code = busyCode(row)!;
    // Of a group it says who is busy.
    if (row.groupId && code === STUDENT_BUSY) {
      const busy = row.sessions.filter(({ blockedBy }) => blockedBy.includes(code));
      const names = studentNames(
        busy.map(({ student }) => student),
        this.language.code(),
      );
      return { key: 'iep.group.busy', params: { names: isolated(names) } };
    }
    const room = row.room ? isolated(row.room.name) : '';
    return { key: blockedOf(code, row.room).key, params: { room } };
  }

  protected open(row: TodayRow): void {
    const all = this.parts().flatMap(({ rows }) => rows.map(rowId));
    const fromHere = all.slice(all.indexOf(rowId(row)));
    this.sheet.open(row, (result) => {
      // It closes with the page too.
      if (this.destroyRef.destroyed) return;
      afterNextRender(
        () => (result === 'started' ? this.runningNow()?.focus() : this.focus(fromHere)),
        { injector: this.injector },
      );
    });
  }

  /** The first line can stand somewhere else by now, or be gone. Then one of those that followed it. */
  private focus(ids: string[]): void {
    const line = ids
      .map((id) => this.host.nativeElement.querySelector<HTMLElement>(`[id="${id}"]`))
      .find((found) => !!found);
    (line ?? this.title()?.nativeElement)?.focus();
  }
}
