import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective, TextLangDirective } from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';
import { IEP_STYLES, IepIsolatedPipe } from '../ui/iep-ui';
import { IepGapsPipe, SessionStatusTag, sinceText } from '../ui/session-text';
import { RecordBar } from './record-bar';
import { RecordingSteps } from './recording-steps';
import { SaveState } from './save-state';
import { SessionBoard } from './session-board';
import { SessionFacts } from './session-facts';
import { SessionFiles } from './session-files';
import { ObjectivesOf, SESSION_LINE } from './session-line';
import { QuestionsBefore, WrittenIn } from './session-questions';

/**
 * A session while it is recorded: one line, and then the board, because that is what the student is waiting for. Below it stands what there is to
 * know of the session, and at the end of the screen the bar with the way to its end. The way back (`back`) and what else belongs to the page
 * are for the page to give.
 */
@Component({
  selector: 'app-record-session',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepGapsPipe,
    IepIsolatedPipe,
    MatButton,
    ObjectivesOf,
    QuestionsBefore,
    RecordBar,
    SaveState,
    SessionBoard,
    SessionFacts,
    SessionFiles,
    SessionStatusTag,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @if (store.session(); as s) {
      <div class="line">
        <ng-content select="[back]" />
        <div class="where">
          <h2 #title tabindex="-1">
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
      @let inert = store.isHeld() ? '' : null;
      @if (asksBefore()) {
        <app-questions-before
          class="top"
          place="top"
          [attr.inert]="inert"
          [(writtenIn)]="writtenIn"
        />
      }
      <app-session-board [attr.inert]="inert" />
      @if (asksBefore()) {
        <app-questions-before
          class="below"
          place="below"
          [attr.inert]="inert"
          [(writtenIn)]="writtenIn"
        />
      }
      <app-session-files class="below" [session]="s" />
      <section class="card below">
        <h2 class="card-title">{{ 'iep.record.about' | transloco }}</h2>
        <app-session-facts [session]="s" />
        @if (store.recordError(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <div class="actions">
          @if (s.runningSince) {
            <button
              matButton="outlined"
              type="button"
              [appWaits]="!!store.step()"
              (click)="later.emit()"
            >
              {{ 'iep.record.saveForLater' | transloco }}
            </button>
          }
          @if (store.canUndoStart()) {
            <button
              matButton="outlined"
              type="button"
              [appWaits]="!!store.step()"
              (click)="steps().undoStart()"
            >
              {{ 'iep.record.undoStart' | transloco }}
            </button>
          }
        </div>
      </section>
      <ng-content />
      <app-record-bar
        [finishKey]="
          s.status === 'Incomplete' ? 'iep.record.finish.missingTitle' : 'iep.record.finish.title'
        "
        (undo)="steps().undo()"
        (finish)="steps().finish()"
      >
        @if (name(); as who) {
          <strong class="who"
            ><bdi>{{ who }}</bdi></strong
          >
        }
        <app-save-state (toConflict)="toChoice.emit()" />
      </app-record-bar>
    }
  `,
  styles: [
    IEP_STYLES,
    SESSION_LINE,
    `
      :host {
        display: block;
      }
      p {
        margin: 0 0 12px;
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
      .below:not(:empty) {
        margin-block-start: 16px;
      }
      .top:not(:empty) {
        margin-block-end: 12px;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-start: 12px;
      }
      .who {
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class RecordSession implements HasUnsavedChanges {
  protected readonly store = inject(SessionRecordStore);
  protected readonly since = sinceText();
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly board = viewChild(SessionBoard);
  private readonly files = viewChild(SessionFiles);
  protected readonly asksBefore = computed(() =>
    this.store.session()?.questions.some((q) => q.timing === 'BeforeSession'),
  );
  protected readonly writtenIn = signal<WrittenIn | null>(null);

  readonly steps = input.required<RecordingSteps>();
  /** Whose board it is, for a page with more than one. It stays in sight with the bar. */
  readonly name = input<string>();
  /** "Save for later" was pressed. */
  readonly later = output<void>();
  /** To the choice between two records. */
  readonly toChoice = output<void>();

  focus(): void {
    this.title()?.nativeElement.focus();
  }

  toBoard(): void {
    this.board()?.focus();
  }

  toFiles(): void {
    this.files()?.focus();
  }

  hasUnsavedChanges(): boolean {
    return !!this.files()?.hasUnsavedChanges();
  }
}
