import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LoadFailed, LocalNamePipe, Tag } from '@shared';
import { Iep } from '../data-access/models';
import { IepSession } from '../data-access/session-models';
import { SessionPlace, SessionsStore } from '../data-access/sessions.store';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe, leadTo } from '../ui/iep-ui';
import { schoolToday } from './day-field';
import { SESSIONS_TITLE } from './iep-titles';
import { SessionItem, setDayId } from './session-item';

/** The id of the name of a service above its sessions without a day. */
const undatedId = (serviceId: string): string => `undated-${serviceId}`;

/**
 * The sessions of an IEP that is or was Active: one school week, and by service those that have no day. It loads by itself, so
 * that the rest of the page does not wait for it, and again after each change of the IEP.
 */
@Component({
  selector: 'app-sessions-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepPersonPipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatIcon,
    SessionItem,
    Tag,
  ],
  providers: [SessionsStore],
  template: `
    <section class="card">
      <h2 #title class="card-title" tabindex="-1" [id]="titleId">
        {{ 'iep.sessions.title' | transloco }}
      </h2>
      @if (store.refusalWithoutPlace(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (store.failed()) {
        <app-load-failed (retry)="store.reload()" />
      }
      @if (store.week(); as week) {
        <div class="week">
          <h3 #weekTitle tabindex="-1" aria-live="polite">
            @if (week.startDate && week.endDate) {
              {{
                'iep.sessions.week.dates'
                  | transloco
                    : {
                        start: (week.startDate | iepDay: 'dayMonth' | iepIsolated),
                        end: (week.endDate | iepDay: 'date' | iepIsolated),
                      }
              }}
            }
          </h3>
          <div class="turn">
            <button
              matButton="outlined"
              type="button"
              disabledInteractive
              [disabled]="store.isFirst()"
              (click)="store.turn(-1)"
            >
              <mat-icon svgIcon="chevron_left" aria-hidden="true" />
              {{ 'iep.sessions.week.previous' | transloco }}
            </button>
            @if (hasThisWeek()) {
              <button
                matButton="outlined"
                type="button"
                disabledInteractive
                [disabled]="store.isThisWeek()"
                (click)="toThisWeek()"
              >
                {{ 'iep.sessions.week.now' | transloco }}
              </button>
            }
            <button
              matButton="outlined"
              type="button"
              disabledInteractive
              [disabled]="store.isLast()"
              (click)="store.turn(1)"
            >
              {{ 'iep.sessions.week.next' | transloco }}
              <mat-icon iconPositionEnd svgIcon="chevron_right" aria-hidden="true" />
            </button>
          </div>
        </div>
        <ol class="days" [style.--days]="week.days.length">
          @for (day of week.days; track day.date) {
            <li class="day">
              <h4>{{ day.date | iepDay: 'weekday' }}</h4>
              @if (day.dayOffName) {
                <p class="off">
                  {{ 'iep.sessions.week.dayOff' | transloco }}: <bdi>{{ day.dayOffName }}</bdi>
                </p>
              } @else if (!day.isSchoolDay) {
                <p class="off">{{ 'iep.sessions.week.noSchool' | transloco }}</p>
              }
              @if (day.sessions.length) {
                <ul>
                  @for (s of day.sessions; track s.id) {
                    <li>
                      <app-session-item
                        [session]="s"
                        place="week"
                        [canSetDays]="week.canSetDays"
                        (saved)="afterSaving(s, $event, 'week')"
                      />
                    </li>
                  }
                </ul>
              } @else if (day.isSchoolDay && !day.dayOffName) {
                <p class="muted">{{ 'iep.sessions.week.none' | transloco }}</p>
              }
            </li>
          }
        </ol>

        <div class="undated">
          <h3>{{ 'iep.sessions.undated.title' | transloco }}</h3>
          @for (s of services(); track s.id) {
            @let list = store.listOf(s.id);
            <div class="service">
              <h4 tabindex="-1" [id]="undatedIdOf(s.id)">
                {{ s.service | localName }}
                <span class="muted">{{ s.provider | iepPerson }}</span>
                @if (s.hasEnded) {
                  <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
                }
              </h4>
              @if (s.withoutDay) {
                <button
                  matButton
                  type="button"
                  [attr.aria-expanded]="list.isOpen"
                  [attr.aria-controls]="list.isOpen ? undatedIdOf(s.id) + '-list' : null"
                  (click)="store.toggle(s.id)"
                >
                  <mat-icon
                    [svgIcon]="list.isOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'"
                    aria-hidden="true"
                  />
                  {{
                    'iep.sessions.undated.count' | transloco: { n: s.withoutDay, total: s.sessions }
                  }}
                  <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
                </button>
              } @else {
                <p class="muted">{{ 'iep.sessions.undated.none' | transloco }}</p>
              }
              @if (list.isOpen) {
                <div [id]="undatedIdOf(s.id) + '-list'">
                  @if (list.items; as items) {
                    <ul>
                      @for (one of items; track one.id) {
                        <li>
                          <app-session-item
                            [session]="one"
                            place="list"
                            [canSetDays]="week.canSetDays"
                            (saved)="afterSaving(one, $event, 'list')"
                          />
                        </li>
                      }
                    </ul>
                  }
                  @if (list.failed) {
                    <app-load-failed (retry)="store.read(s.id)" />
                  } @else if (!list.items) {
                    <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
                  } @else if (list.items.length < list.total) {
                    <button
                      matButton="outlined"
                      type="button"
                      disabledInteractive
                      [disabled]="list.loading"
                      (click)="list.loading || store.more(s.id)"
                    >
                      {{ 'iep.sessions.more' | transloco }}
                      <span class="cdk-visually-hidden">{{ s.service | localName }}</span>
                    </button>
                  }
                </div>
              }
            </div>
          } @empty {
            <p class="muted">{{ 'iep.sessions.undated.noSessions' | transloco }}</p>
          }
        </div>
      } @else if (!store.failed()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      h4 {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      ol,
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .week {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-block: 12px;
      }
      .week h3 {
        margin: 0;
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
        display: grid;
        align-content: start;
        gap: 8px;
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      .day ul {
        display: grid;
        gap: 12px;
      }
      .off {
        color: var(--color-text-secondary);
      }
      .undated {
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border-strong);
      }
      .service {
        display: grid;
        justify-items: start;
        gap: 4px;
        padding-block: 8px;
      }
      .service h4 {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
      }
      .service h4 .muted {
        font-weight: 400;
      }
      .service > div {
        inline-size: 100%;
      }
      .service li {
        padding-block: 8px;
        border-block-end: 1px solid var(--color-border);
      }
      .service ul {
        margin-block-end: 8px;
      }
      /* The days beside each other, once each has room for a name and a button. */
      @media (min-width: 1200px) {
        .days {
          display: grid;
          grid-template-columns: repeat(var(--days), minmax(0, 1fr));
          margin-block-end: 16px;
          border-block-start: 1px solid var(--color-border);
        }
        .day {
          padding-inline: 12px;
          border-block-start: 0;
        }
        .day:first-child {
          padding-inline-start: 0;
        }
        .day + .day {
          border-inline-start: 1px solid var(--color-border);
        }
      }
    `,
  ],
})
export class SessionsCard implements HasUnsavedChanges {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly today = schoolToday();
  protected readonly store = inject(SessionsStore);

  readonly iep = input.required<Iep>();
  /** A session has another day. The IEP has the same version as before. */
  readonly dayChanged = output<void>();

  protected readonly titleId = SESSIONS_TITLE;
  protected readonly undatedIdOf = undatedId;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly weekTitle = viewChild<ElementRef<HTMLElement>>('weekTitle');
  private readonly items = viewChildren(SessionItem);

  /** A service outside the dates of the IEP has none. */
  protected readonly services = computed(
    () => this.store.week()?.services.filter((s) => s.sessions > 0) ?? [],
  );
  /** Once the IEP is over, the API answers for today with its last week. */
  protected readonly hasThisWeek = computed(
    () => (this.store.thisWeek()?.endDate ?? '') >= this.today(),
  );

  constructor() {
    let isRead = false;
    // The number of sessions, their provider and their length can change with every edit of the IEP.
    effect(() => {
      this.iepVersion();
      untracked(() => {
        if (isRead) this.store.reload();
        else this.store.show(null);
        isRead = true;
      });
    });
    // The form that would say it is gone, and the focus with it.
    effect(() => {
      if (this.store.refusalWithoutPlace()) {
        untracked(() => this.focusAfterRender(() => this.title().nativeElement));
      }
    });
    // "My sessions" leads here, and the page is long.
    afterNextRender(() => {
      const { fragment } = this.router.parseUrl(this.router.url);
      if (fragment === SESSIONS_TITLE) leadTo(this.title().nativeElement);
    });
  }

  private readonly iepVersion = computed(() => this.iep().version);

  hasUnsavedChanges(): boolean {
    return this.items().some((item) => item.hasUnsavedChanges());
  }

  protected toThisWeek(): void {
    if (!this.store.isThisWeek()) this.store.show(null);
  }

  /** The next session of the list is one key away. One of the week keeps the focus while the week still has it. */
  protected afterSaving(before: IepSession, after: IepSession, place: SessionPlace): void {
    this.dayChanged.emit();
    const list = this.store.listOf(before.sessionServiceId).items ?? [];
    const at = list.findIndex((s) => s.id === before.id);
    const next = place === 'week' ? after : (list[at + 1] ?? list[at - 1]);
    this.focusAfterRender(
      () =>
        (next && this.find(setDayId(next.id))) ||
        (place === 'week'
          ? this.weekTitle()?.nativeElement
          : this.find(undatedId(before.sessionServiceId))),
    );
  }

  private find(id: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[id="${id}"]`);
  }

  private focusAfterRender(place: () => HTMLElement | null | undefined): void {
    afterNextRender(() => place()?.focus(), { injector: this.injector });
  }
}
