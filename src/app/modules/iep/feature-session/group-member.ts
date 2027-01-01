import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HasUnsavedChanges, listText, localText, TextLangDirective } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { SessionFilesStore } from '../data-access/session-files.store';
import { SessionRecordStore } from '../data-access/session-record.store';
import { differences, looksSame } from '../data-access/session-values';
import { SessionOfGroup } from '../data-access/today-models';
import { IEP_STYLES, IepStudentNamePipe, IepTextPipe, isolated } from '../ui/iep-ui';
import { SessionStatusTag } from '../ui/session-text';
import { RecordSession } from './record-session';
import { RecordingSteps } from './recording-steps';
import { RefusedDay } from './refused-day';
import { RefusedResultText } from './refused-result';
import { SessionChanged } from './session-changed';
import { SessionNotShown } from './session-not-shown';

/**
 * The board of one student of a group. It has a store of its own, so nothing that is recorded for one student can reach another. What is not
 * about recording is on the page of the session.
 */
@Component({
  selector: 'app-group-member',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepStudentNamePipe,
    IepTextPipe,
    RecordSession,
    RefusedDay,
    RefusedResultText,
    RouterLink,
    SessionChanged,
    SessionNotShown,
    SessionStatusTag,
    TranslocoPipe,
    TextLangDirective,
  ],
  providers: [
    SessionRecordStore,
    { provide: RecordEditing, useExisting: SessionRecordStore },
    SessionFilesStore,
  ],
  template: `
    @if (store.session(); as s) {
      <app-session-changed />
      <app-refused-day />
      @if (refused().length) {
        <!-- The card that says it too can be far down, or be gone with the board. -->
        <section class="card not-taken">
          <strong>{{ 'iep.record.moved.lost' | transloco }}</strong>
          <ul>
            @for (o of refused(); track o.objectiveId) {
              <li>
                <bdi>{{ o.performance | iepText }}</bdi>
                <app-refused-result [objectiveId]="o.objectiveId" />
              </li>
            }
          </ul>
        </section>
      }
      @if (s.canRecord) {
        <app-record-session
          [steps]="steps"
          [name]="member().student | iepStudentName"
          (later)="saveForLater()"
          (toChoice)="changed()?.focus()"
        >
          <p class="below">
            <a [routerLink]="['/iep/sessions', s.id]" [state]="from()">{{
              'iep.group.toSession' | transloco
            }}</a>
          </p>
        </app-record-session>
      } @else {
        <section class="card">
          <div class="title">
            <h2 #title class="card-title" tabindex="-1">
              {{ 'iep.record.titles.' + s.status | transloco }}
            </h2>
            <app-session-status [status]="s.status" />
          </div>
          <a [routerLink]="['/iep/sessions', s.id]" [state]="from()">{{
            'iep.group.toSession' | transloco
          }}</a>
        </section>
      }
    } @else {
      <app-session-not-shown />
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
        /* Below the tabs, which stay at the top of the screen. */
        scroll-margin-block-start: 72px;
      }
      :host([hidden]) {
        display: none;
      }
      p {
        margin: 0;
      }
      ul {
        display: grid;
        gap: 8px;
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
        overflow-wrap: anywhere;
      }
      .not-taken {
        margin-block-end: 16px;
      }
      .below {
        margin-block-start: 16px;
      }
      a {
        display: inline-block;
        min-block-size: 44px;
        align-content: center;
        font-weight: 500;
      }
    `,
  ],
})
export class GroupMember implements HasUnsavedChanges, OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  readonly store = inject(SessionRecordStore);
  private readonly uploads = inject(SessionFilesStore);

  readonly member = input.required<SessionOfGroup>();
  /** Its tab is the open one. */
  readonly isOpen = input.required<boolean>();
  /** The state of the navigation to the page of the session. */
  readonly from = input<object>({});
  /** It was started just now: the focus goes to the title once it is there. */
  readonly leads = input(false);
  /** Saved for later, so it no longer runs. */
  readonly saved = output<void>();

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly recording = viewChild(RecordSession);
  protected readonly changed = viewChild(SessionChanged);

  readonly steps = new RecordingSteps(
    {
      top: () => this.focus(),
      board: () => this.recording()?.toBoard(),
      files: () => this.recording()?.toFiles(),
      choice: () => this.changed()?.focus(),
    },
    () => this.member().student,
  );

  protected readonly refused = computed(() =>
    [...this.store.refused().values()].map(({ objective }) => objective),
  );
  /** All that was recorded here and not taken. The same loss is the same object. */
  private readonly notTaken = computed(() => {
    const lost = [
      ...[this.store.lost(), this.store.movedOn()?.lost],
      ...[...this.store.refused().values(), ...this.store.gone()],
    ];
    return lost.filter((one) => !!one);
  });
  private readonly seen = signal<readonly unknown[]>([]);
  /** The page is on its way out, so what comes to light now would be on the screen for a moment only. */
  readonly isLeaving = signal(false);
  /** Something of it has not been on the screen. */
  readonly hasUnseen = computed(() => this.notTaken().some((one) => !this.seen().includes(one)));
  /** For who does not see the page. What was not taken goes first, by its name. */
  readonly said = computed(() =>
    this.notTaken().length
      ? this.transloco.translate<string>('iep.group.notTaken', { work: this.workNotTaken() })
      : this.steps.said(),
  );
  /** How it stands, for its tab: whether all is saved, or what became of the session. */
  readonly mark = computed(() => {
    const status = this.store.session()?.status;
    if (this.notTaken().length) return 'iep.group.notAllSaved';
    if (this.store.isUnsaved()) return 'iep.record.saveStates.notSaved';
    if (!status) return this.store.loading() ? null : 'iep.group.notLoaded';
    return status === 'Draft' ? 'iep.record.saveStates.saved' : `iep.sessions.statuses.${status}`;
  });

  constructor() {
    effect(() => {
      const notTaken = this.notTaken();
      if (this.isOpen() && !this.isLeaving()) this.seen.set(notTaken);
    });
  }

  ngOnInit(): void {
    void this.store.open(this.member().session.id).then(() => {
      if (this.leads()) this.focus();
    });
  }

  hasUnsavedChanges(): boolean {
    return (
      this.store.isUnsaved() ||
      this.uploads.isUnsent() ||
      this.steps.hasUnsavedChanges() ||
      !!this.recording()?.hasUnsavedChanges()
    );
  }

  /** On the title, which says where the session is now. */
  focus(): void {
    this.afterRender(() => (this.recording() ?? this.title()?.nativeElement)?.focus());
  }

  /** Leads to its top, where it says what was not taken. */
  show(): void {
    const { nativeElement } = this.host;
    this.afterRender(() => {
      nativeElement.focus({ preventScroll: true });
      nativeElement.scrollIntoView?.({ block: 'start' });
    });
  }

  protected async saveForLater(): Promise<void> {
    if (!(await this.steps.saveForLater())) return;
    this.focus();
    this.saved.emit();
  }

  /** The names of the objectives, and of what else of the record is lost. */
  private workNotTaken(): string {
    const lang = this.language.code();
    const names = [
      ...this.refused().map((o) => localText(lang, o.performance)),
      ...this.store.gone().map((a) => localText(lang, a.question)),
    ];
    for (const lost of [this.store.lost(), this.store.movedOn()?.lost]) {
      if (!lost) continue;
      const { objectives, questions, details } = differences(lost.page, lost.saved, looksSame);
      const ofBoard = lost.board.filter((o) => objectives.includes(o.objectiveId));
      const { answers } = lost.page;
      names.push(
        ...ofBoard.map((o) => localText(lang, o.performance)),
        ...questions.flatMap((id) => (answers[id] ? [localText(lang, answers[id].question)] : [])),
        ...details.map((key) => this.transloco.translate<string>(`iep.record.${key}`)),
      );
    }
    return listText([...new Set(names)].map(isolated), lang);
  }

  private afterRender(then: () => void): void {
    afterNextRender(then, { injector: this.injector });
  }
}
