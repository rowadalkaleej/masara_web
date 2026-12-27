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
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  HasUnsavedChanges,
  LoadFailed,
  LocalNamePipe,
  PageHeader,
  Tag,
  listText,
  localText,
} from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { NotSent, SessionChangeStore } from '../data-access/session-change.store';
import { AROUND_RECORD, SessionRecordStore } from '../data-access/session-record.store';
import { FormInPlace } from '../feature-iep/form-in-place';
import { PartDialog } from '../feature-iep/iep-dialog';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import {
  IEP_STYLES,
  IepIsolatedPipe,
  IepPersonPipe,
  IepStudentNamePipe,
  IepTextPipe,
  isolated,
  leadTo,
} from '../ui/iep-ui';
import {
  IepGapsPipe,
  IepSessionNamePipe,
  SessionStatusTag,
  notHeldKey,
  sinceText,
} from '../ui/session-text';
import { StartRefusalAlert } from '../ui/start-refusal';
import { ChangeNotSent } from './change-not-sent';
import { ChangeSession } from './change-session';
import { FinishSheet, SheetResult } from './finish-sheet';
import { isFromToday, isJustStarted } from './just-started';
import { LostRecordText } from './lost-record';
import { NotHeldForm, NotHeldStep } from './not-held-form';
import { RecordBar } from './record-bar';
import { SaveState } from './save-state';
import { SessionBoard } from './session-board';
import { SessionChanged } from './session-changed';
import { PastChanges, WaitingChange } from './session-changes';
import { SessionFacts } from './session-facts';
import { SessionGuardian } from './session-guardian';
import { ObjectivesOf, SESSION_LINE } from './session-line';
import { SessionRecordView } from './session-record-view';
import { SubstitutePart } from './substitute-part';
import { undoer } from './undone-text';

/**
 * The page of one session. Before the start it says what there is to know, and that it was not held can be said there. Whoever records it
 * has the live board, and everybody else reads what was recorded. A Complete one is changed on a copy, with a reason. Made for one hand on
 * a phone.
 */
@Component({
  selector: 'app-session-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    ChangeNotSent,
    ChangeSession,
    IepGapsPipe,
    IepIsolatedPipe,
    IepPersonPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    IepTextPipe,
    LoadFailed,
    LocalNamePipe,
    LostRecordText,
    MatButton,
    MatIcon,
    NotHeldForm,
    ObjectivesOf,
    PageHeader,
    PastChanges,
    RecordBar,
    RouterLink,
    SaveState,
    SessionBoard,
    SessionChanged,
    SessionFacts,
    SessionGuardian,
    SessionRecordView,
    SessionStatusTag,
    StartRefusalAlert,
    SubstitutePart,
    Tag,
    TranslocoPipe,
    WaitingChange,
  ],
  providers: [
    SessionRecordStore,
    { provide: RecordEditing, useExisting: SessionRecordStore },
    { provide: NotHeldStep, useExisting: SessionRecordStore },
    SessionChangeStore,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    @if (store.session(); as s) {
      <app-page-header
        [title]="s.student | iepStudentName"
        [subtitle]="(s.service | localName) + ' · ' + (s | iepSessionName)"
      >
        @if (!s.canRecord && !change.isOpen()) {
          <a actions matButton="outlined" [routerLink]="back().link" [fragment]="back().fragment">
            {{ back().key | transloco }}
          </a>
        }
      </app-page-header>
      @if (change.notSent(); as notSent) {
        <app-change-not-sent class="above" [notSent]="notSent" (closed)="toTop()" />
      }
      <app-session-changed />
      @if (aroundError(); as e) {
        <div #around class="alert alert-danger above" role="alert" tabindex="-1">
          {{ e | transloco }}
        </div>
      }
      @if (store.refusedDay(); as refused) {
        <div class="alert alert-danger" role="alert">
          {{
            refused.key
              | transloco: { startDate: (refused.startDate || null | appDate | iepIsolated) }
          }}
        </div>
      }
      @if (change.isOpen()) {
        <app-change-session (undone)="said.set($event)" />
      } @else if (s.canRecord) {
        <!-- One line, and then the board: that is what the student is waiting for. -->
        <div class="line">
          <a
            class="back"
            [routerLink]="back().link"
            [fragment]="back().fragment"
            [attr.aria-label]="back().key | transloco"
          >
            <mat-icon svgIcon="arrow_back" aria-hidden="true" />
          </a>
          <div class="where">
            <h2 #top tabindex="-1">
              @if (s.status === 'Incomplete') {
                {{ 'iep.record.titles.Incomplete' | transloco }}
              } @else if (s.runningSince) {
                {{
                  (s.isLeftOpenTooLong ? 'iep.record.openSince' : 'iep.record.runningSince')
                    | transloco: { at: (since(s.runningSince) | iepIsolated) }
                }}
              } @else {
                {{ 'iep.record.savedForLater' | transloco }}
              }
            </h2>
            <app-objectives-of [session]="s" />
          </div>
          <app-session-status [status]="s.status" />
        </div>
        @if (s.isLeftOpenTooLong) {
          <div class="alert alert-warning too-long">
            <div>
              <strong>{{ 'iep.record.leftOpenTooLong.title' | transloco }}</strong>
              <p>{{ 'iep.record.leftOpenTooLong.hint' | transloco }}</p>
            </div>
          </div>
        }
        @if (s.status === 'Incomplete') {
          <p>
            @if (store.missing().length) {
              {{ 'iep.record.missing' | transloco }} {{ store.missing() | iepGaps }}
            } @else {
              {{ 'iep.record.readyToComplete' | transloco }}
            }
          </p>
        }
        <app-session-board [attr.inert]="store.isHeld() ? '' : null" />
        <section class="card below">
          <h2 class="card-title">{{ 'iep.record.about' | transloco }}</h2>
          <app-session-facts [session]="s" />
          @if (stepError(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="actions">
            @if (s.runningSince) {
              <button
                matButton="outlined"
                type="button"
                [disabled]="!!store.step()"
                (click)="saveForLater()"
              >
                {{ 'iep.record.saveForLater' | transloco }}
              </button>
            }
            @if (store.canUndoStart()) {
              <button
                matButton="outlined"
                type="button"
                [disabled]="!!store.step()"
                (click)="undoStart()"
              >
                {{ 'iep.record.undoStart' | transloco }}
              </button>
            }
          </div>
        </section>
        @if (s.canSetGuardianView) {
          <app-session-guardian class="below" [session]="s" />
        }
        <app-record-bar
          [finishKey]="
            s.status === 'Incomplete' ? 'iep.record.finish.missingTitle' : 'iep.record.finish.title'
          "
          (undo)="said.set(undo(store))"
          (finish)="finish()"
        >
          <app-save-state (toConflict)="changed()?.focus()" />
        </app-record-bar>
      } @else {
        @if (waiting(); as c) {
          <app-waiting-change class="above" [session]="s" [change]="c" (decided)="toTop()" />
        }
        <section class="card">
          <div class="title">
            <h2 #top class="card-title" tabindex="-1">
              {{ 'iep.record.titles.' + s.status | transloco }}
            </h2>
            <app-session-status [status]="s.status" />
          </div>
          @if (s.needsRecording) {
            <p class="needs">
              <app-tag tone="gold">{{ 'iep.sessions.marks.needsRecording' | transloco }}</app-tag>
              {{
                (s.canStart
                  ? 'iep.record.needsRecording.yours'
                  : 'iep.record.needsRecording.others'
                ) | transloco
              }}
            </p>
          }
          @if (s.isUnfinished) {
            <p>{{ 'iep.record.unfinished' | transloco }}</p>
          }
          @if (s.isContentHidden) {
            <p>
              {{
                (s.isUnfinished ? 'iep.record.unfinishedHidden' : 'iep.record.hidden') | transloco
              }}
            </p>
          }
          @if (s.status === 'Incomplete' && store.missing().length) {
            <p>{{ 'iep.record.missing' | transloco }} {{ store.missing() | iepGaps }}</p>
          }
          @if (s.status === 'Complete') {
            @if (s.isEnteredLate) {
              <p>
                <app-tag>{{ 'iep.sessions.marks.enteredLate' | transloco }}</app-tag>
                {{ 'iep.record.enteredLate' | transloco }}
              </p>
            }
            <p>
              {{
                (isChanged() ? 'iep.record.changes.wasChanged' : 'iep.record.completeHint')
                  | transloco
              }}
              @if (s.iep.status === 'Active') {
                {{ 'iep.record.onlyWithReason' | transloco }}
              }
            </p>
          }
          @if (s.notHeld; as n) {
            <dl class="fields">
              <dt>{{ 'iep.record.notHeld.reason' | transloco }}</dt>
              <dd>
                {{ notHeldKey(n) | transloco }}
                @if (n.text) {
                  <p class="text">
                    <bdi>{{ n.text }}</bdi>
                  </p>
                }
              </dd>
              @if (n.by) {
                <dt>{{ 'iep.record.notHeld.by' | transloco }}</dt>
                <dd>
                  {{
                    'iep.record.byAt'
                      | transloco
                        : {
                            name: (n.by | iepPerson | iepIsolated),
                            at: (n.at | appDate: 'datetime' | iepIsolated),
                          }
                  }}
                </dd>
              }
            </dl>
            @if (n.reason === 'IepEnded') {
              <p>{{ 'iep.record.notHeld.iepEnded' | transloco }}</p>
            }
          }
          <app-session-facts [session]="s" />
          @if (store.startRefusal(); as r) {
            <app-start-refusal class="part" [refusal]="r" />
          } @else if (stepError()) {
            <div class="alert alert-danger" role="alert">{{ stepError()! | transloco }}</div>
          }
          @if (s.canStart) {
            <h3>{{ 'iep.record.toRecord' | transloco }}</h3>
            <ul>
              @for (o of toRecord(); track o.objectiveId) {
                <li>
                  <bdi>{{ o.performance | iepText }}</bdi>
                </li>
              } @empty {
                <li>{{ 'iep.record.nothingToRecord' | transloco }}</li>
              }
            </ul>
          }
          @if (place.opened() && s.canMarkNotHeld) {
            <app-not-held-form class="form" (closed)="place.close()" (marked)="toTop()" />
          } @else {
            <div class="ways">
              @if (s.canStart) {
                <button
                  class="start"
                  matButton="filled"
                  type="button"
                  [disabled]="!!store.step()"
                  (click)="start(false)"
                >
                  <mat-icon svgIcon="play_arrow" aria-hidden="true" />
                  {{ 'iep.record.start' | transloco }}
                </button>
              }
              @if (s.canEnterAsHeld) {
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="!!store.step()"
                  (click)="start(true)"
                >
                  {{ 'iep.record.alreadyHeld' | transloco }}
                </button>
              }
              @if (s.canMarkNotHeld) {
                <button
                  #notHeldButton
                  matButton="outlined"
                  type="button"
                  [disabled]="!!store.step()"
                  (click)="place.open('notHeld')"
                >
                  {{ 'iep.record.notHeld.open' | transloco }}
                </button>
              }
              @if (s.canSetBack) {
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="!!store.step()"
                  (click)="setBack()"
                >
                  {{ 'iep.record.notHeld.setBack' | transloco }}
                </button>
              }
              @if (s.canChange || s.canPropose) {
                <button
                  matButton="outlined"
                  type="button"
                  [disabled]="!!store.step()"
                  (click)="change.open()"
                >
                  {{
                    (s.canChange
                      ? 'iep.record.change.change.open'
                      : 'iep.record.change.propose.open'
                    ) | transloco
                  }}
                </button>
              }
            </div>
          }
          @if (s.canSetSubstitute) {
            <app-substitute-part class="part" [session]="s" />
          }
        </section>
        @if (!s.isContentHidden && hasRecord()) {
          <app-session-record-view class="below" [session]="s" />
        }
        @if (past().length) {
          <app-past-changes class="below" [changes]="past()" />
        }
        @if (s.canSetGuardianView) {
          <app-session-guardian class="below" [session]="s" />
        }
      }
    } @else {
      <app-page-header [title]="'iep.record.title' | transloco" />
      @if (change.notSent(); as notSent) {
        <app-change-not-sent class="above" [notSent]="notSent" />
      }
      @if (store.error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        @if (store.lost(); as lost) {
          <section class="card">
            <app-lost-record [lost]="lost" />
          </section>
        }
      } @else if (store.loading()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      } @else {
        <app-load-failed (retry)="store.retry()" />
      }
    }
    <p class="cdk-visually-hidden" role="status">{{ said() }}</p>
  `,
  styles: [
    IEP_STYLES,
    SESSION_LINE,
    `
      /* For a thumb. */
      :host {
        --mat-button-filled-container-height: 48px;
        --mat-button-outlined-container-height: 48px;
        --mat-button-text-container-height: 44px;
        display: block;
      }
      p,
      ul {
        margin: 0 0 12px;
      }
      ul {
        padding-inline-start: 24px;
        overflow-wrap: anywhere;
      }
      h3 {
        margin-block-start: 16px;
      }
      .fields + app-session-facts {
        display: block;
        margin-block-start: 8px;
      }
      .alert {
        margin-block: 12px 0;
      }
      .too-long {
        margin-block: 0 12px;
      }
      .too-long p {
        margin: 0;
      }
      .above {
        display: block;
        margin-block: 0 16px;
      }
      .below {
        display: block;
        margin-block-start: 16px;
      }
      .part {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .form {
        margin-block-start: 16px;
      }
      /* Below each other on a phone, with room between them for a thumb. */
      .ways {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 16px;
        margin-block-start: 12px;
      }
      .ways:empty {
        display: none;
      }
      .start {
        --mat-button-filled-container-height: 64px;
        --mat-button-filled-label-text-size: 17px;
        inline-size: 100%;
        max-inline-size: 26rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-start: 12px;
      }
    `,
  ],
})
export class SessionPage implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly sheet = new PartDialog<FinishSheet, null, SheetResult>(FinishSheet);
  protected readonly undo = undoer();
  protected readonly since = sinceText();
  protected readonly notHeldKey = notHeldKey;
  protected readonly store = inject(SessionRecordStore);
  protected readonly change = inject(SessionChangeStore);

  /** From the route. */
  readonly id = input.required<string>();
  private readonly top = viewChild<ElementRef<HTMLElement>>('top');
  private readonly around = viewChild<ElementRef<HTMLElement>>('around');
  private readonly notHeldButton = viewChild('notHeldButton', { read: ElementRef<HTMLElement> });
  private readonly board = viewChild(SessionBoard);
  private readonly changing = viewChild(ChangeSession);
  private readonly notHeldForm = viewChild(NotHeldForm);
  private readonly substitute = viewChild(SubstitutePart);
  private readonly decision = viewChild(WaitingChange);
  protected readonly changed = viewChild(SessionChanged);
  protected readonly place = new FormInPlace<'notHeld'>(() =>
    this.notHeldButton()?.nativeElement.focus(),
  );

  /** For who does not see the page: what was taken back, and when the connection goes and comes. A tap says nothing here. */
  protected readonly said = signal('');

  private readonly isAround = computed(() => {
    const step = this.store.lastStep();
    return !!step && AROUND_RECORD.has(step);
  });
  /** Why a step of the recording was not taken. */
  protected readonly stepError = computed(() => (this.isAround() ? null : this.store.stepError()));
  /** Why another one was not. What it was about can be gone from the page. */
  protected readonly aroundError = computed(() =>
    this.isAround() ? this.store.stepError() : null,
  );
  protected readonly hasRecord = computed(() => {
    const status = this.store.session()?.status;
    return status === 'Draft' || status === 'Incomplete' || status === 'Complete';
  });
  /** On a Planned session the board says what can be recorded once it is started. */
  protected readonly toRecord = computed(() =>
    this.store.board().filter((o) => !o.notRecordedBecause),
  );
  protected readonly waiting = computed(() =>
    this.store.session()?.changes.find((c) => c.status === 'Waiting'),
  );
  protected readonly past = computed(
    () => this.store.session()?.changes.filter((c) => c.status !== 'Waiting') ?? [],
  );
  /** What is recorded is not what was signed. */
  protected readonly isChanged = computed(() =>
    this.past().some((c) => c.status === 'Accepted' || c.status === 'Applied'),
  );
  private readonly isFromToday = isFromToday(this.router);
  protected readonly back = computed(() => {
    if (this.isFromToday) {
      return { key: 'iep.record.toToday', link: ['/iep/today'], fragment: undefined };
    }
    const s = this.store.session();
    return s?.isMine
      ? { key: 'iep.record.toMySessions', link: ['/iep/sessions'], fragment: undefined }
      : { key: 'iep.record.toIep', link: ['/iep/ieps', s?.iep.id], fragment: SESSIONS_TITLE };
  });

  constructor() {
    const isStarted = isJustStarted(this.router);
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.change.leave();
        this.place.close();
        void this.store.open(id).then(() => {
          if (isStarted) this.toTop();
        });
      });
    });
    // It heard that something is not saved, so it hears when it is: only then, and not when the session went on without it.
    let isTold = false;
    effect(() => {
      const { failing, session, conflict, movedOn, isUnsaved } = this.store;
      if (failing()) {
        if (!isTold) untracked(() => this.say('iep.record.said.notSaved'));
        isTold = true;
      } else if (isTold && (!session() || conflict() || movedOn())) {
        isTold = false;
        this.said.set('');
      } else if (isTold && !isUnsaved()) {
        isTold = false;
        untracked(() => this.say('iep.record.said.savedAgain'));
      }
    });
    effect(() => {
      if (this.aroundError()) untracked(() => this.afterRender(() => leadTo(this.aroundEl())));
    });
    effect(() => {
      if (!this.store.session()?.canMarkNotHeld) untracked(() => this.place.close());
    });
    // The copy went: it was sent, or the person let go of it. When it was not sent, what was entered has the focus.
    let wasOpen = false;
    let entered: NotSent | null = null;
    effect(() => {
      const isOpen = this.change.isOpen();
      const notSent = untracked(this.change.notSent);
      if (wasOpen && !isOpen && (!notSent || notSent === entered)) untracked(() => this.toTop());
      wasOpen = isOpen;
      entered = notSent;
    });
  }

  hasUnsavedChanges(): boolean {
    const parts = [this.changing(), this.notHeldForm(), this.substitute(), this.decision()];
    return (
      this.store.isUnsaved() ||
      this.sheet.hasUnsavedChanges() ||
      parts.some((part) => part?.hasUnsavedChanges())
    );
  }

  /** For the guard of the route. */
  saveToLeave(): Promise<void> {
    return this.store.saveToLeave();
  }

  protected beforeUnload(event: Event): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    void this.store.save();
  }

  protected async start(alreadyHeld: boolean): Promise<void> {
    if (await this.store.start(alreadyHeld)) this.toTop();
  }

  protected async undoStart(): Promise<void> {
    if (await this.store.undoStart()) this.toTop();
  }

  protected async setBack(): Promise<void> {
    if (await this.store.setBack()) this.toTop();
  }

  protected async saveForLater(): Promise<void> {
    // Nothing is saved before the person has chosen.
    if (this.store.conflict()) {
      this.changed()?.focus();
      return;
    }
    const loose = this.store.loose();
    if (loose.length) {
      const lang = this.language.code();
      const names = loose.map((o) => isolated(localText(lang, o.performance)));
      const isSure = await this.confirm.ask({
        titleKey: 'iep.record.loose.title',
        messageKey: 'iep.record.loose.message',
        params: { names: listText(names, lang) },
        acceptKey: 'iep.record.loose.accept',
        danger: true,
      });
      if (!isSure) return;
      this.store.dropLoose();
    }
    const { link, fragment } = this.back();
    if (await this.store.saveForLater()) await this.router.navigate(link, { fragment });
  }

  protected finish(): void {
    this.store.stepError.set(null);
    this.sheet.open(null, (result) => {
      if (this.store.conflict()) this.changed()?.focus();
      else if (result === 'board') this.board()?.focus();
      else if (result === 'done') this.toTop();
    });
  }

  /** The title says where the session is now. */
  protected toTop(): void {
    this.afterRender(() => (this.changing() ?? this.top()?.nativeElement)?.focus());
  }

  private aroundEl(): HTMLElement | undefined {
    return this.around()?.nativeElement;
  }

  private afterRender(then: () => void): void {
    afterNextRender(then, { injector: this.injector });
  }

  private say(key: string, params?: Record<string, string>): void {
    this.said.set(this.transloco.translate(key, params));
  }
}
