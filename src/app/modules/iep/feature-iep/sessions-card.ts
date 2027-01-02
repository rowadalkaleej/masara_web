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
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  SectionTitle,
  Tag,
  localName,
  WaitsDirective,
  TextLangDirective,
  Sentence,
  LocalPairPipe,
} from '@shared';
import { Iep } from '../data-access/models';
import { DaySaved, SessionsStore } from '../data-access/sessions.store';
import { IepDayPipe, dayInWords } from '../ui/day-text';
import { IEP_STYLES, IepIsolatedPipe, IepPersonPipe, isolated, leadTo } from '../ui/iep-ui';
import { SessionLink } from '../ui/session-link';
import { IepRefusalParamsPipe, IepSessionNamePipe } from '../ui/session-text';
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
    LocalPairPipe,
    TranslocoPipe,
    AppDatePipe,
    IepDayPipe,
    IepIsolatedPipe,
    IepPersonPipe,
    IepRefusalParamsPipe,
    IepSessionNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatIcon,
    MatTooltip,
    SessionItem,
    SessionLink,
    Tag,
    SectionTitle,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  providers: [SessionsStore],
  template: `
    <section class="card">
      <h2
        #title
        class="card-title"
        tabindex="-1"
        [id]="titleId"
        [appSectionTitle]="'iep.sessions.title' | transloco"
      >
        {{ 'iep.sessions.title' | transloco }}
      </h2>
      @if (store.refusalWithoutPlace(); as e) {
        <div class="alert alert-danger" role="alert">
          <div>
            <strong
              ><bdi>{{ e.session.service | localName }}</bdi
              >, {{ e.session | iepSessionName }}</strong
            >
            <p><app-sentence [key]="e.key" [params]="e | iepRefusalParams" /></p>
          </div>
        </div>
      }
      @if (store.failed()) {
        <app-load-failed (retry)="store.reload()" />
      }
      @if (toDecide().length) {
        <div class="to-decide">
          <h3>{{ 'iep.sessions.toDecide.title' | transloco }}</h3>
          <ul>
            @for (c of toDecide(); track c.changeId) {
              <li>
                <bdi>{{ c.service | localName }}</bdi>&ngsp;<app-session-link
                  [session]="{ id: c.sessionId, service: c.service, number: c.number, total: null }"
                />
                @if (c.isOfFile) {
                  <app-tag>{{ 'iep.sessions.toDecide.file' | transloco }}</app-tag>
                }
                <span class="muted"
                  ><app-sentence
                    [key]="
                      c.heldDate ? 'iep.sessions.toDecide.by' : 'iep.sessions.toDecide.byNoDay'
                    "
                    [params]="{
                      day: (c.heldDate | appDate | iepIsolated),
                      name: (c.by | iepPerson | iepIsolated),
                    }"
                /></span>
              </li>
            }
          </ul>
        </div>
      }
      @if (store.week(); as week) {
        <div class="week">
          <h3 #weekTitle tabindex="-1" aria-live="polite">
            @if (week.startDate && week.endDate) {
              {{
                'iep.sessions.week.dates'
                  | transloco
                    : {
                        start: (week.startDate | appDate | iepIsolated),
                        end: (week.endDate | appDate | iepIsolated),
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
              [matTooltip]="store.isFirst() ? ('iep.sessions.week.isFirst' | transloco) : ''"
              (click)="turn(-1)"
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
                [matTooltip]="store.isThisWeek() ? ('iep.sessions.week.isNow' | transloco) : ''"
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
              [matTooltip]="store.isLast() ? ('iep.sessions.week.isLast' | transloco) : ''"
              (click)="turn(1)"
            >
              {{ 'iep.sessions.week.next' | transloco }}
              <mat-icon iconPositionEnd svgIcon="chevron_right" aria-hidden="true" />
            </button>
          </div>
        </div>
        <ol class="days" [style.--days]="week.days.length">
          @for (day of week.days; track day.date) {
            <li class="day">
              <h4>{{ day.date | iepDay: 'dayAndMonth' }}</h4>
              @if (day.dayOffNameAr) {
                <p class="off">
                  {{ 'iep.sessions.week.dayOff' | transloco }}:
                  <bdi>{{ day | localPair: 'dayOff' }}</bdi>
                </p>
              } @else if (!day.isSchoolDay) {
                <p class="off">{{ 'iep.sessions.week.noSchool' | transloco }}</p>
              }
              @if (day.sessions.length) {
                <ul>
                  @for (s of day.sessions; track s.id) {
                    <li>
                      <app-session-item [session]="s" place="week" [canSetDays]="week.canSetDays" />
                    </li>
                  }
                </ul>
              } @else if (day.isSchoolDay && !day.dayOffNameAr) {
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
                <bdi>{{ s.service | localName }}</bdi>&ngsp;<span class="muted"
                  ><bdi>{{ s.provider | iepPerson }}</bdi></span
                >
                @if (s.hasEnded) {
                  <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
                }
              </h4>
              <p>
                {{
                  'iep.sessions.held' | transloco: { held: s.held, total: s.total ?? s.sessions }
                }}
              </p>
              @if (s.withoutDay) {
                <button
                  matButton
                  type="button"
                  [attr.aria-expanded]="list.isOpen"
                  [attr.aria-controls]="list.isOpen ? undatedIdOf(s.id) + '-list' : null"
                  (click)="toggle(s.id)"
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
                          />
                        </li>
                      }
                    </ul>
                  }
                  @if (list.failed) {
                    <app-load-failed (retry)="store.readList(s.id)" />
                  } @else if (!list.items) {
                    <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
                  } @else if (list.items.length < list.total) {
                    <button
                      matButton="outlined"
                      type="button"
                      [appWaits]="list.loading"
                      (click)="store.more(s.id)"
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
      .to-decide {
        margin-block-start: 12px;
        padding-inline-start: 12px;
        border-inline-start: 4px solid var(--color-gold);
      }
      .to-decide li {
        display: flex;
        flex-wrap: wrap;
        gap: 0 8px;
        padding-block: 4px;
        overflow-wrap: anywhere;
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
  private readonly confirm = inject(ConfirmService);
  private readonly injector = inject(Injector);
  private readonly inWords = dayInWords();
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly today = schoolToday();
  protected readonly store = inject(SessionsStore);

  readonly iep = input.required<Iep>();

  protected readonly titleId = SESSIONS_TITLE;
  protected readonly undatedIdOf = undatedId;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly weekTitle = viewChild<ElementRef<HTMLElement>>('weekTitle');
  private readonly items = viewChildren(SessionItem);

  /** A service outside the dates of the IEP has none. */
  protected readonly services = computed(
    () => this.store.week()?.services.filter((s) => s.sessions > 0) ?? [],
  );
  /** Every reader gets the changes that wait. Only who may change the IEP has something to do about them. */
  protected readonly toDecide = computed(() =>
    this.iep().canEdit ? (this.store.week()?.waitingChanges ?? []) : [],
  );
  /** Once the IEP is over, the API answers for today with its last week. */
  protected readonly hasThisWeek = computed(
    () => (this.store.thisWeek()?.endDate ?? '') >= this.today(),
  );

  constructor() {
    // The number of sessions, their provider and their length can change with every edit of the IEP.
    effect(() => {
      this.iepVersion();
      untracked(() => this.store.follow(this.iep()));
    });
    this.store.saved.pipe(takeUntilDestroyed()).subscribe((saved) => this.afterSaving(saved));
    // The form that would say it is gone, and the focus can be gone with it.
    effect(() => {
      if (this.store.refusalWithoutPlace()) {
        untracked(() => this.focusWhenLost(() => this.title().nativeElement));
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

  protected async turn(weeks: 1 | -1): Promise<void> {
    if (weeks < 0 ? this.store.isFirst() : this.store.isLast()) return;
    if (await this.maySkip((item) => item.place() === 'week')) this.store.turn(weeks);
  }

  protected async toThisWeek(): Promise<void> {
    if (this.store.isThisWeek()) return;
    if (await this.maySkip((item) => item.place() === 'week')) this.store.show(null);
  }

  protected async toggle(serviceId: string): Promise<void> {
    const isInList = (item: SessionItem) =>
      item.place() === 'list' && item.session().sessionServiceId === serviceId;
    if (await this.maySkip(isInList)) this.store.toggle(serviceId);
  }

  /** Asks before sessions go out of sight with a day that was typed and not saved, as before the page is left. */
  private async maySkip(goes: (item: SessionItem) => boolean): Promise<boolean> {
    if (!this.items().some((item) => goes(item) && item.losesDay())) return true;
    return this.confirm.ask({
      titleKey: 'iep.sessions.unsaved.title',
      messageKey: 'iep.sessions.unsaved.message',
      acceptKey: 'iep.sessions.unsaved.accept',
      danger: true,
    });
  }

  /** The next session of the list is one key away. One of the week keeps the focus while the week still has it. */
  private afterSaving({ before, after, place }: DaySaved): void {
    const { service, number, plannedDate } = after;
    this.notifications.success(plannedDate ? 'iep.sessions.daySet' : 'iep.sessions.dayCleared', {
      service: isolated(localName(this.language.code(), service.nameAr, service.nameEn)),
      number,
      day: plannedDate && isolated(this.inWords(plannedDate, 'dayAndMonth')),
    });
    const list = this.store.listOf(before.sessionServiceId).items ?? [];
    const at = list.findIndex((s) => s.id === before.id);
    const next = place === 'week' ? after : (list[at + 1] ?? list[at - 1]);
    this.focusWhenLost(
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

  /** Whoever went on to something else meanwhile keeps the focus there. */
  private focusWhenLost(place: () => HTMLElement | null | undefined): void {
    afterNextRender(
      () => {
        if (document.activeElement === document.body) place()?.focus();
      },
      { injector: this.injector },
    );
  }
}
