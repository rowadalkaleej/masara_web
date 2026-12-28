import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { SessionRecordStore } from '../data-access/session-record.store';
import { SessionOfGroup } from '../data-access/today-models';
import { IEP_STYLES, IepStudentNamePipe } from '../ui/iep-ui';
import { SessionStatusTag } from '../ui/session-text';
import { RecordSession } from './record-session';
import { RecordingSteps } from './recording-steps';
import { RefusedDay } from './refused-day';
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
    RecordSession,
    RefusedDay,
    RouterLink,
    SessionChanged,
    SessionNotShown,
    SessionStatusTag,
    TranslocoPipe,
  ],
  providers: [SessionRecordStore, { provide: RecordEditing, useExisting: SessionRecordStore }],
  template: `
    @if (store.session(); as s) {
      <app-session-changed />
      <app-refused-day />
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
      }
      :host([hidden]) {
        display: none;
      }
      p {
        margin: 0;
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
  private readonly injector = inject(Injector);
  readonly store = inject(SessionRecordStore);

  readonly member = input.required<SessionOfGroup>();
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
      choice: () => this.changed()?.focus(),
    },
    () => this.member().student,
  );
  /** How it stands, for its tab: whether all is saved, or what became of the session. */
  readonly mark = computed(() => {
    const status = this.store.session()?.status;
    if (this.store.isUnsaved() || this.store.lost()) return 'iep.record.saveStates.notSaved';
    if (!status) return null;
    return status === 'Draft' ? 'iep.record.saveStates.saved' : `iep.sessions.statuses.${status}`;
  });

  ngOnInit(): void {
    void this.store.open(this.member().session.id).then(() => {
      if (this.leads()) this.focus();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.store.isUnsaved() || this.steps.hasUnsavedChanges();
  }

  /** On the title, which says where the session is now. */
  focus(): void {
    afterNextRender(() => (this.recording() ?? this.title()?.nativeElement)?.focus(), {
      injector: this.injector,
    });
  }

  protected async saveForLater(): Promise<void> {
    if (!(await this.steps.saveForLater())) return;
    this.focus();
    this.saved.emit();
  }
}
