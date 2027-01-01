import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormGroup, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import {
  AUTH_ERROR,
  ApiError,
  AuthService,
  LanguageService,
  NavBadgesService,
  NotificationService,
  BranchContextService,
  CARE_TEAM_ROLES,
} from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { StudentNamePipe } from '@modules/students';
import {
  AppDatePipe,
  BarAction,
  ConfirmService,
  ErrorKey,
  FormField,
  PageHeader,
  Tag,
  TitleActions,
  guardianNames,
  PageAbove,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { Subscription, catchError, of, timeout } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { LiveConnection, LiveProblem } from '../data-access/live-connection';
import { LiveEvent, LiveMessagesRead } from '../data-access/live-events';
import { liveProblem } from '../data-access/live-problem';
import {
  ConversationDetails,
  ConversationLine,
  ConversationMember,
  ConversationMessage,
  ConversationReader,
  GuardianPresence,
  MyChild,
  ReportLine,
  RequestedActivity,
} from '../data-access/models';
import { CP } from '../data-access/permissions';
import { Reloads } from '../data-access/reloads';
import { followWaitingCount } from '../data-access/waiting-count';
import { AttachmentPicker } from '../ui/attachment-picker';
import { ConversationStatusTag } from '../ui/conversation-status';
import { ConversationTitlePipe, conversationTitles } from '../ui/conversation-title';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, isFocusLeftBy } from '../ui/focus';
import { Address, AddressedPipe } from '../ui/address';
import { isolated } from '../ui/isolated';
import { LiveNotice } from '../ui/live-notice';
import { showNotFoundOn404 } from '../ui/not-found';
import { pageVisible } from '../ui/page-visible';
import { messageControls } from '../ui/text-control';
import { ReportRequestAnswers } from '../feature-report-request/report-request-answers';
import { ActivityList } from './activity-list';
import {
  HistoryDialog,
  HistoryDialogData,
  HistoryDialogResult,
  historyDialog,
} from './history-dialog';
import { isBelowScreen, placeKeeper } from './keep-place';
import { ConversationLineView, lineText } from './line';
import { MemberList } from './member-list';
import { Message } from './message';
import { PresenceList } from './presence-list';
import { timelineOf } from './timeline';
import { Typists, TypingLine } from './typing-line';

/** How often the other side is told that the person still writes. */
const TYPING_EVERY_MS = 3_000;
/** After this, the next load asks again. */
const MY_CHILDREN_TIMEOUT_MS = 30_000;
/** After this, what was read is told again. */
const READ_TIMEOUT_MS = 30_000;
/** Enough of a message to have been shown: half of it, or half of the screen for a long one. */
const SHOWN_PART = 0.5;

/** A conversation, for the guardians and the Supervisors alike: its messages, oldest first, and a box to reply for those
 * who may. What the others do shows by itself, and leaves the person where they are. */
@Component({
  selector: 'app-conversation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    AddressedPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    FormField,
    StudentNamePipe,
    ConversationStatusTag,
    ConversationTitlePipe,
    MatFormField,
    MatInput,
    MatButton,
    AttachmentPicker,
    LiveNotice,
    ActivityList,
    ConversationLineView,
    MemberList,
    Message,
    PresenceList,
    ReportRequestAnswers,
    Tag,
    TitleActions,
    TypingLine,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (conversation(); as c) {
      <app-page-header
        [title]="c | conversationTitle"
        [subtitle]="c.student | studentName"
        [above]="above()"
      >
        <!-- A phone has room for the three of a Supervisor, and not for the five of the Head Supervisor. -->
        <app-title-actions actions stays="refresh" [inBar]="actions()" [roomOnPhone]="3" />
      </app-page-header>
      <app-live-notice [problem]="liveProblem()" (resumed)="live.resume()" />
      @if (failed()) {
        <div class="alert alert-danger" role="alert">
          {{ 'conversations.conversation.failed' | addressed | transloco }}
        </div>
      }
      @if (actionError(); as e) {
        @let why = e.key | addressed;
        <div class="alert alert-danger" role="alert">
          <app-sentence [key]="why" [params]="e.params" />
        </div>
      }
      @if (c.isHidden) {
        <p class="card hidden">
          <app-tag>{{ 'conversations.history.hidden.label' | transloco }}</app-tag>
          <span>{{ 'conversations.history.hidden.note' | transloco }}</span>
        </p>
      }
      @if (c.reportDiscussion; as report) {
        <p class="card report">
          {{ 'conversations.report.about' | transloco }}
          <!-- Each side has a page of its own for it. -->
          @if (reader(); as r) {
            @if (r === 'guardian' && report.isWithdrawn) {
              <!-- They can no longer read it. -->
              <bdi>{{ report.firstDay | appDate }}</bdi> –
              <bdi>{{ report.lastDay | appDate }}</bdi>
            } @else {
              <a
                [routerLink]="
                  r === 'guardian'
                    ? ['/my-children', c.student.id, 'reports', report.reportId]
                    : ['/iep/reports', report.reportId]
                "
                ><bdi>{{ report.firstDay | appDate }}</bdi> –
                <bdi>{{ report.lastDay | appDate }}</bdi></a
              >
            }
          }
        </p>
      }
      @if (c.canManageMembers) {
        <app-member-list
          [conversationId]="c.id"
          [members]="c.members ?? []"
          [asked]="asked()"
          (changed)="membersChanged($event)"
          (outdated)="refresh()"
        />
      }
      @if (c.activityRequest; as request) {
        <app-activity-list
          [conversationId]="c.id"
          [request]="request"
          (changed)="activityChanged($event)"
          (outdated)="refresh()"
        />
      }
      @if (canAnswerWithReport()) {
        <app-report-request-answers
          [conversationId]="c.id"
          [studentId]="c.student.id"
          [linkedIds]="linkedReportIds()"
          (linked)="reportsChanged()"
          (outdated)="refresh()"
        />
      }
      <section class="card" aria-labelledby="messages-title">
        <div class="head">
          <h2 id="messages-title" class="card-title">
            {{ 'conversations.conversation.messages' | transloco }}
          </h2>
          <!-- A hidden one waits for nobody; its mark is above. -->
          @if (!c.isHidden && reader(); as r) {
            <app-conversation-status [status]="c.status" [reader]="r" />
          }
        </div>
        @if (reader() === 'staff' && c.presence?.length) {
          <app-presence-list [people]="c.presence!" />
        }
        <ol class="messages">
          @for (entry of timeline(); track entry.id) {
            @if (entry.message; as m) {
              <li #item #entryItem [attr.data-id]="m.id">
                <app-conversation-message
                  [conversationId]="c.id"
                  [message]="m"
                  [own]="c.canWrite && !isWithdrawn() && !!m.author && m.author.userId === userId()"
                  [canHide]="c.canHideMessages && m.authorRole === 'Guardian'"
                  [showReaders]="reader() === 'staff'"
                  [asked]="asked()"
                  (changed)="messageChanged($event)"
                  (outdated)="refresh()"
                />
              </li>
            } @else if (entry.line) {
              <li #entryItem>
                <app-conversation-line
                  [conversationId]="c.id"
                  [line]="entry.line"
                  [studentId]="c.student.id"
                  [reader]="reader()"
                  [canRemoveReport]="canAnswerWithReport()"
                  (reportRemoved)="reportRemoved($event)"
                  (outdated)="refresh()"
                />
              </li>
            }
          } @empty {
            <li class="muted">{{ 'conversations.conversation.noMessages' | transloco }}</li>
          }
        </ol>
        @if (unseen(); as firstId) {
          <div #unseenButton class="unseen">
            <button matButton="filled" type="button" (click)="showUnseen(firstId)">
              {{ 'conversations.conversation.toNewMessages' | transloco }}
            </button>
          </div>
        }
        <app-typing-line [typists]="typists.all()" [reader]="reader()" />
      </section>
      @if (isWithdrawn()) {
        <p #reply class="card muted withdrawn">
          {{
            'conversations.report.withdrawn.' + (reader() === 'staff' ? 'staff' : 'guardian')
              | transloco
          }}
        </p>
      } @else if (c.isStudentSuspended) {
        <p #reply class="card muted">
          {{ 'conversations.errors.conversations.student_suspended' | transloco }}
        </p>
      } @else if (c.canWrite) {
        <form #reply class="card" [formGroup]="form" (ngSubmit)="send(c.id)" novalidate>
          @if (error(); as e) {
            @let why = e.key | addressed;
            <div class="alert alert-danger" role="alert">
              <app-sentence [key]="why" [params]="e.params" />
            </div>
          }
          @if (c.status === 'Closed' && reader() === 'guardian') {
            <p class="reopens muted">
              {{ 'conversations.conversation.closedReopens' | transloco }}
            </p>
          }
          <app-form-field
            [label]="'conversations.conversation.reply' | addressed | transloco"
            for="reply"
            [required]="!form.controls.files.value.length"
            [control]="form.controls.text"
          >
            <mat-form-field>
              <textarea
                matInput
                id="reply"
                rows="4"
                formControlName="text"
                dir="auto"
                (input)="typed(c.id)"
              ></textarea>
            </mat-form-field>
          </app-form-field>
          <app-attachment-picker
            class="files"
            [control]="form.controls.files"
            [disabled]="busy()"
          />
          <div class="form-actions">
            <button matButton="filled" type="submit" [appWaits]="busy()">
              {{ 'conversations.conversation.send' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <p #reply class="card muted">
          {{
            (isOnlyGuardian()
              ? 'conversations.conversation.studentLeft'
              : 'conversations.errors.conversations.read_only'
            )
              | addressed
              | transloco
          }}
        </p>
      }
    } @else if (failed()) {
      <app-page-header [title]="list().labelKey | transloco" [above]="[list()]" />
      <div class="card">
        <p>{{ 'conversations.conversation.failed' | addressed | transloco }}</p>
        <button matButton="outlined" type="button" (click)="refresh()">
          {{ 'conversations.conversation.refresh' | transloco }}
        </button>
      </div>
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  providers: [Address],
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .report {
      margin-block: 0 16px;
    }
    .hidden {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-block: 0 16px;
    }
    .card-title {
      margin: 0;
    }
    app-presence-list {
      margin-block-start: 8px;
    }
    ol {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    li {
      padding-block: 12px;
      /* Below the notice, which stays at the top. */
      scroll-margin-block-start: 56px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    /* Over the messages at the bottom of the screen, taking no room of its own. */
    .unseen {
      position: sticky;
      inset-block-end: 16px;
      z-index: 1;
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
      block-size: 0;
    }
    .reopens {
      margin: 0 0 12px;
    }
    .files {
      display: block;
      margin-block-start: 12px;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ConversationPage {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly branches = inject(BranchContextService);
  private readonly language = inject(LanguageService);
  private readonly guardianName = guardianNames();
  private readonly transloco = inject(TranslocoService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(NavBadgesService);
  private readonly moveFocus = focusMover();
  private readonly destroyRef = inject(DestroyRef);
  protected readonly live = inject(LiveConnection);
  private readonly titleOf = conversationTitles();

  readonly id = input.required<string>();

  protected readonly conversation = signal<ConversationDetails | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  private readonly closing = signal(false);
  /** Why the conversation was not closed, hidden or moved. */
  protected readonly actionError = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup(messageControls());
  private readonly formDirective = viewChild(FormGroupDirective);
  /** Counts the conversations opened on this page, so an answer that arrives late leaves the next one alone. */
  private visit = 0;
  /** Counts how often the person asked for the conversation again. */
  protected readonly asked = signal(0);

  private readonly reloads = new Reloads<ConversationDetails>(
    {
      request: (quiet) => {
        this.toldMeanwhile = [];
        if (!quiet) this.failed.set(false);
        this.askForMyChildren(quiet);
        return quiet ? this.api.conversation(this.id(), true) : this.api.conversation(this.id());
      },
      next: (c) => {
        this.failed.set(false);
        this.show(this.toldMeanwhile.reduce((now, change) => change(now), c));
      },
      error: (e) => {
        showNotFoundOn404(this.router, e);
        this.failed.set(e.status !== 404);
      },
    },
    this.destroyRef,
  );
  /** Changes told during a request, whose answer may be from before them. */
  private toldMeanwhile: ((c: ConversationDetails) => ConversationDetails)[] = [];

  /** Null until known. Asked for by the role too: the permission is missing in the Staff portal. */
  private readonly myChildren = signal<readonly MyChild[] | null>(
    this.auth.isGuardian() || this.auth.hasPermission(CP.myChildrenView) ? null : [],
  );
  private myChildrenRequest: Subscription | null = null;

  protected readonly userId = computed(() => this.auth.user()?.id);

  /** A guardian who does not work in the school. They can only read when the student left the school. */
  protected readonly isOnlyGuardian = computed(
    () => this.auth.isGuardian() && !this.auth.hasBothPortals(),
  );

  /** The side the reader takes part on, or null while not known, which every load asks for until it is. A Supervisor
   * reads about their own child as a guardian, as the API has it. Children who left the school are not among
   * `myChildren`. */
  protected readonly reader = computed<ConversationReader | null>(() => {
    const children = this.myChildren();
    const studentId = this.conversation()?.student.id;
    if (!children) return null;
    return this.isOnlyGuardian() || children.some((c) => c.studentId === studentId)
      ? 'guardian'
      : 'staff';
  });

  /** The list it stands in for this reader: their own, the inbox of the branch, or those they were added to. */
  protected readonly list = computed(() => {
    const conversation = this.conversation();
    const isGuardian = conversation
      ? this.reader() === 'guardian'
      : this.auth.portal() === 'guardian';
    if (isGuardian) return { labelKey: 'nav.myConversations', link: '/conversations' };
    const isAdded =
      conversation?.canClose === undefined && this.branches.holdsRole(CARE_TEAM_ROLES);
    return isAdded
      ? { labelKey: 'nav.addedConversations', link: '/conversations/added' }
      : { labelKey: 'nav.branchInbox', link: '/conversations/inbox' };
  });
  protected readonly above = computed<PageAbove[]>(() => (this.reader() ? [this.list()] : []));

  /** Its report was withdrawn. It is only read then, and nothing opens it again. */
  protected readonly isWithdrawn = computed(
    () => !!this.conversation()?.reportDiscussion?.isWithdrawn,
  );

  /** The Supervisors, whom the API says about closing. A hidden request is only read. */
  protected readonly canAnswerWithReport = computed(() => {
    const c = this.conversation();
    return c?.kind === 'ReportRequest' && c.canClose !== undefined && c.canWrite;
  });
  protected readonly linkedReportIds = computed(() =>
    (this.conversation()?.lines ?? []).flatMap((l) => ('report' in l ? [l.report.reportId] : [])),
  );
  /** Whether it can go to another student: a question unless a Supervisor started it, which its first message says, and a
   * report request only while no report is in it. */
  private readonly canMove = computed(() => {
    const c = this.conversation();
    return c?.kind === 'Question'
      ? c.messages[0]?.authorRole !== 'Supervisor'
      : c?.kind === 'ReportRequest' && !this.linkedReportIds().length;
  });

  protected readonly actions = computed<BarAction[]>(() => {
    const c = this.conversation();
    if (!c) return [];
    const canActOnHistory = c.canActOnHistory && !c.isHidden;
    const all: (BarAction | false)[] = [
      c.canReadAudit && {
        key: 'audit',
        labelKey: 'conversations.audit.open',
        link: ['/conversations', c.id, 'audit'],
      },
      canActOnHistory &&
        this.canMove() && {
          key: 'move-conversation',
          labelKey: 'conversations.history.move.action',
          run: () => this.actOnHistory('move', c),
        },
      canActOnHistory && {
        key: 'hide-conversation',
        labelKey: 'conversations.history.hide.action',
        run: () => this.actOnHistory('hide', c),
      },
      !!c.canClose &&
        !this.isWithdrawn() && {
          key: 'close',
          labelKey: 'conversations.close.action',
          waits: this.closing(),
          run: () => void this.close(c.id),
        },
      {
        key: 'refresh',
        labelKey: 'conversations.conversation.refresh',
        run: () => this.ask(),
      },
    ];
    return all.filter((action) => action !== false);
  });

  /** The messages, with the lines about members, activities and reports among them. */
  protected readonly timeline = computed(() => {
    const conversation = this.conversation();
    return conversation ? timelineOf(conversation) : [];
  });
  /** The messages only: a line is not read or answered. */
  private readonly items = viewChildren<ElementRef<HTMLElement>>('item');
  private readonly entryItems = viewChildren<ElementRef<HTMLElement>>('entryItem');
  private readonly afterMessages = viewChild<string, ElementRef<HTMLElement>>('reply', {
    read: ElementRef,
  });
  private readonly keepPlace = placeKeeper(
    () => this.entryItems().map((item) => item.nativeElement),
    () => this.afterMessages()?.nativeElement,
  );

  protected readonly typists = new Typists(this.destroyRef);
  private typingToldAt = -Infinity;
  private typingRequest: Subscription | null = null;

  /** The first of the messages that came in below what the person was reading. */
  protected readonly unseen = signal<string | null>(null);
  private readonly unseenButton = viewChild<ElementRef<HTMLElement>>('unseenButton');
  /** The same array until a message is added. */
  private readonly elements = computed(() => this.items().map((item) => item.nativeElement), {
    equal: (a, b) => a.length === b.length && a.every((element, i) => element === b[i]),
  });
  /** The messages that are on the screen now. */
  private readonly shownIds = signal<ReadonlySet<string>>(new Set(), {
    equal: (a, b) => a.size === b.size && [...a].every((id) => b.has(id)),
  });
  private readonly pageVisible = pageVisible();
  /** The furthest message a guardian was shown, which may be off the screen again. */
  private shownUpTo: string | undefined;
  /** The last message the API knows they read. */
  private readUpTo: string | undefined;
  /** The message the API is being told about. */
  private tellingUpTo: string | undefined;
  /** The API was told that they were shown a conversation that has no message yet. */
  private readWithoutMessages = false;

  private readonly currentProblem = liveProblem(this.reloads);
  /** The same, once it is on the screen. */
  protected readonly liveProblem = signal<LiveProblem | null>(null);

  constructor() {
    inject(Address).isTogether = () =>
      this.conversation()?.kind === 'ReportDiscussion' && this.reader() === 'guardian';
    toObservable(this.id)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.open());

    this.live.events(this.destroyRef).subscribe((event) => this.told(event));
    followWaitingCount();

    effect(() => {
      const problem = this.currentProblem();
      untracked(() => {
        // The notice moves what is below it.
        if (problem !== this.liveProblem()) this.keepPlace(() => this.liveProblem.set(problem));
      });
    });
    this.watchMessages();
    this.tellWhatWasRead();
    this.destroyRef.onDestroy(() => this.tellRestOfRead());
  }

  private open(): void {
    // A notification can open another conversation while this page is open.
    this.tellRestOfRead();
    this.conversation.set(null);
    this.error.set(null);
    this.busy.set(false);
    this.closing.set(false);
    this.actionError.set(null);
    this.visit++;
    this.clearForm();
    this.typists.clear();
    this.stopTyping();
    this.unseen.set(null);
    this.shownUpTo = this.readUpTo = this.tellingUpTo = undefined;
    this.readWithoutMessages = false;
    this.reloads.now();
  }

  /** The person asks for it. */
  private ask(): void {
    this.asked.update((n) => n + 1);
    this.actionError.set(null);
    this.refresh();
  }

  protected refresh(): void {
    this.reloads.now();
  }

  /** With each load for someone with both portals: once the Guardian portal is closed they take part as staff, until it is open again. */
  private askForMyChildren(quiet: boolean): void {
    if (this.myChildren() && !this.auth.hasBothPortals()) return;
    if (this.myChildrenRequest && !this.myChildrenRequest.closed) return;
    this.myChildrenRequest = this.api
      .myChildren(quiet)
      .pipe(
        timeout(MY_CHILDREN_TIMEOUT_MS),
        // Any other failure says nothing about the side they are on.
        catchError((e: Partial<ApiError>) =>
          of(e.code === AUTH_ERROR.guardianPortalClosed ? [] : this.myChildren()),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((children) => this.myChildren.set(children));
  }

  // ------------------------------------------------------------------ live

  /** The status and the messages are always read, never taken from the event: two events may come in the wrong order. */
  private told(event: LiveEvent): void {
    if (event.name === 'connected') {
      this.reloads.soon();
    } else if (event.name === 'presence') {
      this.apply((c) => withPresence(c, event.data));
    } else if (event.name === 'conversationOverdue' || event.data.conversationId !== this.id()) {
      // Overdue is a mark in the branch inbox only.
      return;
    } else if (event.name === 'typing') {
      this.typists.told(event.data);
    } else if (event.name === 'messagesRead') {
      this.apply((c) => withReader(c, event.data));
    } else {
      this.reloads.soon();
    }
  }

  /** Makes a change that was told in full, without asking for the conversation. */
  private apply(change: (c: ConversationDetails) => ConversationDetails): void {
    if (this.reloads.isRunning) this.toldMeanwhile.push(change);
    const now = this.conversation();
    if (!now) return;
    const changed = change(now);
    if (changed !== now) this.keepPlace(() => this.conversation.set(changed));
  }

  /** Shows the conversation as it is now, and tells what others wrote since it was last shown. */
  private show(next: ConversationDetails): void {
    const before = this.conversation();
    if (before?.id !== next.id) {
      this.conversation.set(next);
      return;
    }
    const known = new Set(before.messages.map((m) => m.id));
    const arrived = next.messages.filter((m) => !known.has(m.id));
    const fromOthers = arrived.filter((m) => m.author?.userId !== this.userId());
    const knownLines = new Set(before.lines.map((l) => l.id));
    const newLines = next.lines.filter((l) => !knownLines.has(l.id));
    // They were told of a report as of a message, but it is none: what they read is told again, which marks that as read.
    if (newLines.some((l) => 'report' in l)) {
      this.readUpTo = undefined;
      this.readWithoutMessages = false;
    }
    this.keepPlace(
      () => this.conversation.set(next),
      () => this.noticeUnseen(fromOthers),
    );
    const lines = newLines.filter((l) => l.by?.userId !== this.userId());
    const news = [...this.newsOf(fromOthers), ...lines.map((l) => this.newsOfLine(l))];
    if (news.length) void this.announcer.announce(news.join('. '), 'polite');
  }

  private newsOfLine(line: ConversationLine): string {
    const { key, params } = lineText(line, this.language.code(), this.guardianName);
    return this.transloco.translate(key, params);
  }

  private newsOf(messages: readonly ConversationMessage[]): string[] {
    if (!messages.length) return [];
    return [
      messages.length > 1
        ? this.transloco.translate('conversations.conversation.newMessages')
        : this.transloco.translate('conversations.conversation.newMessageFrom', {
            name: isolated(this.guardianName(messages[0].author)),
          }),
    ];
  }

  private noticeUnseen(messages: readonly ConversationMessage[]): void {
    const first = messages[0] && this.itemOf(messages[0].id);
    if (!first || !isBelowScreen(first)) return;
    this.unseen.update((firstId) => firstId ?? messages[0].id);
  }

  protected showUnseen(firstId: string): void {
    this.unseen.set(null);
    const item = this.itemOf(firstId);
    item?.scrollIntoView({ block: 'start' });
    // The button that had the focus is gone.
    if (item) focusMessage(item);
  }

  private itemOf(messageId: string): HTMLElement | undefined {
    return this.items()
      .map((item) => item.nativeElement)
      .find((item) => item.dataset['id'] === messageId);
  }

  // ------------------------------------------------------------------ reading

  private watchMessages(): void {
    effect((onCleanup) => {
      const elements = this.elements();
      this.shownIds.set(new Set());
      if (!elements.length) return;
      const observer = new IntersectionObserver(
        (entries) => {
          const shownIds = new Set(untracked(this.shownIds));
          for (const { target, intersectionRatio, intersectionRect, rootBounds } of entries) {
            const item = target as HTMLElement;
            const isShown =
              intersectionRatio >= SHOWN_PART ||
              (!!rootBounds && intersectionRect.height >= rootBounds.height * SHOWN_PART);
            if (isShown) shownIds.add(item.dataset['id']!);
            else shownIds.delete(item.dataset['id']!);
          }
          this.shownIds.set(shownIds);
          const newest = elements[elements.length - 1];
          if (!shownIds.has(newest.dataset['id']!)) return;
          if (this.unseenButton()?.nativeElement.contains(document.activeElement)) {
            focusMessage(newest);
          }
          this.unseen.set(null);
        },
        { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
      );
      for (const element of elements) observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** How far the person has really been shown the conversation, each time it is further. It marks their notifications of
   * it as read. Whose reading the others see is for the API to decide. */
  private tellWhatWasRead(): void {
    effect(() => {
      const conversation = this.conversation();
      const shownIds = this.shownIds();
      if (!conversation || conversation.id !== this.id() || !this.pageVisible()) return;
      const ids = conversation.messages.map((m) => m.id);
      if (!ids.length) {
        untracked(() => this.tellReadWithoutMessages(conversation.id));
        return;
      }
      const last = Math.max(...ids.map((id, i) => (shownIds.has(id) ? i : -1)));
      if (last > ids.indexOf(this.shownUpTo ?? '')) this.shownUpTo = ids[last];
      untracked(() => this.tellRead(conversation.id));
    });
  }

  /** One request at a time: what is shown meanwhile is told after it, whether it succeeds or not. */
  private tellRead(id: string): void {
    const messageId = this.shownUpTo;
    if (!messageId || messageId === this.readUpTo || this.tellingUpTo) return;
    const visit = this.visit;
    const answered = (readUpTo: string | undefined) => {
      if (this.destroyRef.destroyed || visit !== this.visit) return;
      this.readUpTo = readUpTo;
      this.tellingUpTo = undefined;
      // The same one is told again after the next reload, when more is shown, or when they come back to the page.
      if (this.shownUpTo !== messageId) this.tellRead(id);
    };
    this.tellingUpTo = messageId;
    // Not cut off when the page is left: they did read it.
    this.api
      .read(id, messageId)
      .pipe(timeout(READ_TIMEOUT_MS))
      .subscribe({
        complete: () => {
          this.countUnopened();
          answered(messageId);
        },
        error: () => answered(this.readUpTo),
      });
  }

  /** There is nothing to scroll to: what it asks is at the top. Told again after the next reload when it failed. */
  private tellReadWithoutMessages(id: string): void {
    if (this.readWithoutMessages) return;
    this.readWithoutMessages = true;
    const visit = this.visit;
    this.api
      .read(id, null)
      .pipe(timeout(READ_TIMEOUT_MS))
      .subscribe({
        // A report that answers a request can be new without a message.
        complete: () => this.countUnopened(),
        error: () => {
          if (visit === this.visit) this.readWithoutMessages = false;
        },
      });
  }

  /** They leave the conversation: what was to be told after the request that still runs is told now. */
  private tellRestOfRead(): void {
    const conversation = this.conversation();
    if (!conversation || !this.shownUpTo || !this.tellingUpTo) return;
    if (this.shownUpTo === this.tellingUpTo) return;
    this.api
      .read(conversation.id, this.shownUpTo)
      .pipe(timeout(READ_TIMEOUT_MS))
      .subscribe({ complete: () => this.countUnopened(), error: () => undefined });
  }

  /** The menu of a guardian counts the conversations with something they have not opened. */
  private countUnopened(): void {
    if (this.auth.portal() === 'guardian') this.badges.refresh(true);
  }

  /** That of a Supervisor counts the conversations that wait for one. */
  private countWaiting(): void {
    if (this.auth.portal() === 'staff') this.badges.refresh(true);
  }

  // ------------------------------------------------------------------ closing

  private async close(id: string): Promise<void> {
    const visit = this.visit;
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.close.title',
      messageKey: 'conversations.close.message',
      acceptKey: 'conversations.close.action',
    });
    if (!confirmed || this.closing() || visit !== this.visit || this.destroyRef.destroyed) return;
    this.closing.set(true);
    this.actionError.set(null);
    // Not cut off when the page is left: that would abort the request.
    this.api.close(id).subscribe({
      next: () => {
        this.notifications.success('conversations.close.done');
        this.countWaiting();
        if (this.destroyRef.destroyed) return;
        if (visit === this.visit) {
          this.closing.set(false);
          // The button that had the focus goes away.
          this.moveFocusFrom('.close', '.refresh');
        }
        if (this.id() === id) this.refresh();
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed || visit !== this.visit) return;
        this.closing.set(false);
        showNotFoundOn404(this.router, e);
        if (e.status === 404) return;
        this.actionError.set(silentErrorKey(e));
      },
    });
  }

  /** Leaves someone alone who went on to something else on the page meanwhile, such as the reply box. */
  private moveFocusFrom(button: string, to: string): void {
    this.moveFocus((host) =>
      isFocusLeftBy(host.querySelector<HTMLElement>(button))
        ? host.querySelector<HTMLElement>(to)
        : null,
    );
  }

  // ------------------------------------------------------------------ history

  /** Hides the whole conversation, or moves it to another student. */
  private actOnHistory(action: HistoryDialogData['action'], c: ConversationDetails): void {
    const visit = this.visit;
    this.actionError.set(null);
    this.dialog
      .open<HistoryDialog, HistoryDialogData, HistoryDialogResult>(
        HistoryDialog,
        historyDialog({ action, conversationId: c.id, title: this.titleOf(c), student: c.student }),
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if (result === 'done') {
          this.notifications.success(`conversations.history.${action}.done`);
          this.countWaiting();
        }
        if (this.destroyRef.destroyed || visit !== this.visit) return;
        if (result === 'done') {
          // At once, so that it is marked even when the reload fails.
          if (action === 'hide')
            this.conversation.update((now) => now && { ...now, isHidden: true });
        } else if (result.error.status !== 404) {
          this.actionError.set(silentErrorKey(result.error));
        }
        // The button that opened the dialog may go away.
        this.moveFocusFrom(`.${action}-conversation`, '.refresh');
        this.refresh();
      });
  }

  // ------------------------------------------------------------------ writing

  /** The person writes in the reply box. */
  protected typed(id: string): void {
    const now = Date.now();
    if (this.busy() || !this.form.controls.text.value.trim()) return;
    if (now - this.typingToldAt < TYPING_EVERY_MS) return;
    this.typingToldAt = now;
    this.typingRequest = this.api
      .typing(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of(undefined)),
      )
      .subscribe();
  }

  /** What they write next is told at once, and what was not told yet does not come after their message. */
  private stopTyping(): void {
    this.typingRequest?.unsubscribe();
    this.typingRequest = null;
    this.typingToldAt = -Infinity;
  }

  /** Shows the change at once, so a deleted or hidden text is gone even when the reload fails. */
  protected messageChanged(message: ConversationMessage): void {
    this.conversation.update(
      (c) => c && { ...c, messages: c.messages.map((m) => (m.id === message.id ? message : m)) },
    );
    this.refresh();
  }

  /** Shows the activity as it is now; its line comes with the reload. */
  protected activityChanged(activity: RequestedActivity): void {
    this.conversation.update((c) => {
      if (!c?.activityRequest) return c;
      const activities = c.activityRequest.activities.map((a) =>
        a.id === activity.id ? activity : a,
      );
      return { ...c, activityRequest: { ...c.activityRequest, activities } };
    });
    this.refresh();
  }

  /** A report was linked. Its line and the status come with the reload. */
  protected reportsChanged(): void {
    this.countWaiting();
    this.refresh();
  }

  /** Takes the line away at once, so that it is gone even when the reload fails. */
  protected reportRemoved({ id }: ReportLine): void {
    this.conversation.update((c) => c && { ...c, lines: c.lines.filter((l) => l.id !== id) });
    // The button that had the focus went with the line.
    this.moveFocusFrom('.remove-report', '.refresh');
    this.refresh();
  }

  /** Shows the change of the members at once; its line comes with the reload. */
  protected membersChanged(members: ConversationMember[]): void {
    this.conversation.update((c) => c && { ...c, members });
    this.refresh();
  }

  /** Empties the box; through the directive when shown, so it no longer counts as submitted. */
  private clearForm(): void {
    const directive = this.formDirective();
    if (directive) {
      directive.resetForm();
    } else {
      this.form.reset();
    }
  }

  protected send(id: string): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const visit = this.visit;
    this.busy.set(true);
    this.error.set(null);
    this.stopTyping();
    const { text, files } = this.form.getRawValue();
    // Not cut off when the page is left: that would abort the request.
    this.api.reply(id, text.trim(), files).subscribe({
      next: (message) => {
        this.countWaiting();
        if (this.destroyRef.destroyed) return;
        if (visit !== this.visit) {
          // Left and come back to meanwhile: read it again, with the reply in it.
          if (this.id() === id) this.refresh();
          return;
        }
        this.busy.set(false);
        this.clearForm();
        const c = this.conversation();
        // A reload may have brought it already.
        if (c && !c.messages.some((m) => m.id === message.id)) {
          this.show({ ...c, messages: [...c.messages, message] });
        }
        // The API works out the status from who wrote last, and others may have written meanwhile.
        this.refresh();
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed || visit !== this.visit) return;
        this.busy.set(false);
        showNotFoundOn404(this.router, e);
        this.error.set(applyFormErrors(this.form, e));
      },
    });
  }
}

function focusMessage(item: HTMLElement): void {
  item.querySelector<HTMLElement>('app-conversation-message')?.focus({ preventScroll: true });
}

/** The same conversation when it is about nobody in it, or when this side is not told. */
function withPresence(c: ConversationDetails, person: GuardianPresence): ConversationDetails {
  if (!c.presence?.some((p) => p.userId === person.userId)) return c;
  return { ...c, presence: c.presence.map((p) => (p.userId === person.userId ? person : p)) };
}

/** Adds a reader to the messages up to the one they read. Those they had read before keep their time,
 * and one that is gone was not read. */
function withReader(c: ConversationDetails, read: LiveMessagesRead): ConversationDetails {
  const last = c.messages.findIndex((m) => m.id === read.messageId);
  const { userId, name, nameEn, readAt } = read;
  let isChanged = false;
  const messages = c.messages.map((m, i) => {
    if (i > last || !m.readBy || m.state === 'Deleted' || m.state === 'Hidden') return m;
    if (m.readBy.some((r) => r.userId === userId)) return m;
    isChanged = true;
    return { ...m, readBy: [...m.readBy, { userId, name, nameEn, readAt }] };
  });
  return isChanged ? { ...c, messages } : c;
}
