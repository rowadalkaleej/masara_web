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
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LocalNamePipe,
  PageHeader,
  Tag,
  PageAbove,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { NotSent, SessionChangeStore } from '../data-access/session-change.store';
import { SessionFilesStore } from '../data-access/session-files.store';
import { SessionRecordStore } from '../data-access/session-record.store';
import { FormInPlace } from '../feature-iep/form-in-place';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import {
  IEP_STYLES,
  IepIsolatedPipe,
  IepPersonPipe,
  IepStudentNamePipe,
  IepTextPipe,
  leadTo,
} from '../ui/iep-ui';
import { IepGapsPipe, IepSessionNamePipe, SessionStatusTag, notHeldKey } from '../ui/session-text';
import { StartRefusalAlert } from '../ui/start-refusal';
import { ChangeNotSent } from './change-not-sent';
import { ChangeSession } from './change-session';
import { isFromToday, isJustStarted } from './just-started';
import { NotHeldForm, NotHeldStep } from './not-held-form';
import { RecordSession } from './record-session';
import { RecordingSteps } from './recording-steps';
import { RefusedDay } from './refused-day';
import { SessionChanged } from './session-changed';
import { PastChanges, WaitingChange } from './session-changes';
import { SessionFacts } from './session-facts';
import { SessionFiles } from './session-files';
import { SessionGuardian } from './session-guardian';
import { SESSION_LINE } from './session-line';
import { SessionNotShown } from './session-not-shown';
import { QuestionList } from './session-questions';
import { SessionRecordView } from './session-record-view';
import { SubstitutePart } from './substitute-part';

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
    LocalNamePipe,
    MatButton,
    MatIcon,
    NotHeldForm,
    PageHeader,
    PastChanges,
    QuestionList,
    RecordSession,
    RefusedDay,
    RouterLink,
    SessionChanged,
    SessionFacts,
    SessionFiles,
    SessionGuardian,
    SessionNotShown,
    SessionRecordView,
    SessionStatusTag,
    StartRefusalAlert,
    SubstitutePart,
    Tag,
    TranslocoPipe,
    WaitingChange,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  providers: [
    SessionRecordStore,
    { provide: RecordEditing, useExisting: SessionRecordStore },
    { provide: NotHeldStep, useExisting: SessionRecordStore },
    SessionChangeStore,
    SessionFilesStore,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    @if (store.session(); as s) {
      <app-page-header
        [title]="s.student | iepStudentName"
        [subtitle]="(s.service | localName | iepIsolated) + ' · ' + (s | iepSessionName)"
        [above]="above()"
      >
        <!-- It leads to the sessions on the page of the IEP. The other ways back are the page above. -->
        @if (back().fragment && !s.canRecord && !change.isOpen()) {
          <a actions matButton="outlined" [routerLink]="back().link" [fragment]="back().fragment">
            {{ back().key | transloco }}
          </a>
        }
      </app-page-header>
      @if (change.notSent(); as notSent) {
        <app-change-not-sent class="above" [notSent]="notSent" (closed)="toTop()" />
      }
      <app-session-changed />
      @if (store.aroundError(); as e) {
        <div #around class="alert alert-danger above" role="alert" tabindex="-1">
          {{ e | transloco }}
        </div>
      }
      <app-refused-day />
      @if (change.isOpen()) {
        <app-change-session (undone)="steps.said.set($event)" />
      } @else if (s.canRecord) {
        <app-record-session
          [steps]="steps"
          (later)="saveForLater()"
          (toChoice)="changed()?.focus()"
        >
          <a
            back
            class="back"
            [routerLink]="back().link"
            [fragment]="back().fragment"
            [attr.aria-label]="back().key | transloco"
          >
            <mat-icon svgIcon="arrow_back" aria-hidden="true" />
          </a>
          @if (s.canSetGuardianView) {
            <app-session-guardian class="below" [session]="s" />
          }
        </app-record-session>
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
              <app-tag tone="waiting">{{
                'iep.sessions.marks.needsRecording' | transloco
              }}</app-tag>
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
                  <app-sentence
                    key="iep.record.byAt"
                    [params]="{
                      name: (n.by | iepPerson | iepIsolated),
                      at: (n.at | appDate: 'datetime' | iepIsolated),
                    }"
                  />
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
          } @else if (store.recordError()) {
            <div class="alert alert-danger" role="alert">
              {{ store.recordError()! | transloco }}
            </div>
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
          @if (s.status === 'Planned' && s.questions.length) {
            <app-question-list class="part" [session]="s" />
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
                  [appWaits]="!!store.step()"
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
                  [appWaits]="!!store.step()"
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
                  [appWaits]="!!store.step()"
                  (click)="place.open('notHeld')"
                >
                  {{ 'iep.record.notHeld.open' | transloco }}
                </button>
              }
              @if (s.canSetBack) {
                <button
                  matButton="outlined"
                  type="button"
                  [appWaits]="!!store.step()"
                  (click)="setBack()"
                >
                  {{ 'iep.record.notHeld.setBack' | transloco }}
                </button>
              }
              @if (s.canChange || s.canPropose) {
                <button
                  matButton="outlined"
                  type="button"
                  [appWaits]="!!store.step()"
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
        @if (hasFiles()) {
          <app-session-files class="below" [session]="s" />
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
      <app-session-not-shown />
    }
    <p class="cdk-visually-hidden" role="status">{{ steps.said() }}</p>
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
    `,
  ],
})
export class SessionPage implements HasUnsavedChanges {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  protected readonly notHeldKey = notHeldKey;
  protected readonly store = inject(SessionRecordStore);
  protected readonly change = inject(SessionChangeStore);

  /** From the route. */
  readonly id = input.required<string>();
  private readonly top = viewChild<ElementRef<HTMLElement>>('top');
  private readonly around = viewChild<ElementRef<HTMLElement>>('around');
  private readonly notHeldButton = viewChild('notHeldButton', { read: ElementRef<HTMLElement> });
  private readonly recording = viewChild(RecordSession);
  private readonly changing = viewChild(ChangeSession);
  private readonly notHeldForm = viewChild(NotHeldForm);
  private readonly substitute = viewChild(SubstitutePart);
  private readonly decision = viewChild(WaitingChange);
  private readonly files = viewChild(SessionFiles);
  private readonly uploads = inject(SessionFilesStore);
  protected readonly changed = viewChild(SessionChanged);
  protected readonly place = new FormInPlace<'notHeld'>(() =>
    this.notHeldButton()?.nativeElement.focus(),
  );

  protected readonly steps = new RecordingSteps({
    top: () => this.toTop(),
    board: () => this.recording()?.toBoard(),
    files: () => this.recording()?.toFiles(),
    choice: () => this.changed()?.focus(),
  });

  protected readonly hasRecord = computed(() => {
    const status = this.store.session()?.status;
    return status === 'Draft' || status === 'Incomplete' || status === 'Complete';
  });
  /** Before the start there are none, but a Supervisor can require some. */
  protected readonly hasFiles = computed(() => {
    const s = this.store.session();
    if (!s || s.isContentHidden) return false;
    return this.hasRecord() || s.canRequireFile || s.requiredFiles.length > 0;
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
  /** Where the person came from, or for who only reads it the IEP. */
  protected readonly above = computed<PageAbove[]>(() => {
    if (this.isFromToday) return [{ labelKey: 'nav.today', link: '/iep/today' }];
    const s = this.store.session();
    return s?.isMine
      ? [{ labelKey: 'nav.sessionsWithStudents', link: '/iep/sessions' }]
      : [{ labelKey: 'iep.title', link: ['/iep/ieps', s?.iep.id] }];
  });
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
        this.uploads.leave();
        this.place.close();
        void this.store.open(id).then(() => {
          if (isStarted) this.toTop();
        });
      });
    });
    effect(() => {
      if (this.store.aroundError())
        untracked(() => this.afterRender(() => leadTo(this.aroundEl())));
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
    const parts = [
      ...[this.changing(), this.notHeldForm(), this.substitute(), this.decision()],
      ...[this.recording(), this.files()],
    ];
    return (
      this.store.isUnsaved() ||
      this.uploads.isUnsent() ||
      this.steps.hasUnsavedChanges() ||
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

  protected async setBack(): Promise<void> {
    if (await this.store.setBack()) this.toTop();
  }

  protected async saveForLater(): Promise<void> {
    const { link, fragment } = this.back();
    if (await this.steps.saveForLater()) await this.router.navigate(link, { fragment });
  }

  /** The title says where the session is now. */
  protected toTop(): void {
    this.afterRender(() =>
      (this.changing() ?? this.recording() ?? this.top()?.nativeElement)?.focus(),
    );
  }

  private aroundEl(): HTMLElement | undefined {
    return this.around()?.nativeElement;
  }

  private afterRender(then: () => void): void {
    afterNextRender(then, { injector: this.injector });
  }
}
