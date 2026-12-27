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
  appDateText,
  listText,
  localText,
} from '@shared';
import { SessionRecordStore } from '../data-access/session-record.store';
import { PartDialog } from '../feature-iep/iep-dialog';
import { SESSIONS_TITLE } from '../feature-iep/iep-titles';
import {
  IEP_STYLES,
  IepIsolatedPipe,
  IepStudentNamePipe,
  IepTextPipe,
  isolated,
} from '../ui/iep-ui';
import { resultWords } from '../ui/result-text';
import { IepGapsPipe, IepSessionNamePipe, SessionStatusTag } from '../ui/session-text';
import { FinishSheet, SheetResult } from './finish-sheet';
import { isJustStarted } from './just-started';
import { LostRecordText } from './lost-record';
import { RecordBar } from './record-bar';
import { SessionBoard } from './session-board';
import { SessionChanged } from './session-changed';
import { SessionFacts } from './session-facts';
import { SessionRecordView } from './session-record-view';

/**
 * The page of one session. Before the start it says what there is to know. Whoever records it has the live board, and everybody else
 * reads what was recorded. Made for one hand on a phone.
 */
@Component({
  selector: 'app-session-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepGapsPipe,
    IepIsolatedPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    IepTextPipe,
    LoadFailed,
    LocalNamePipe,
    LostRecordText,
    MatButton,
    MatIcon,
    PageHeader,
    RecordBar,
    RouterLink,
    SessionBoard,
    SessionChanged,
    SessionFacts,
    SessionRecordView,
    SessionStatusTag,
    TranslocoPipe,
  ],
  providers: [SessionRecordStore],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    @if (store.session(); as s) {
      <app-page-header
        [title]="s.student | iepStudentName"
        [subtitle]="(s.service | localName) + ' · ' + (s | iepSessionName)"
      >
        @if (!s.canRecord) {
          <a actions matButton="outlined" [routerLink]="back().link" [fragment]="back().fragment">
            {{ back().key | transloco }}
          </a>
        }
      </app-page-header>
      <app-session-changed />
      @if (store.refusedDay(); as refused) {
        <div class="alert alert-danger" role="alert">
          {{
            refused.key
              | transloco: { startDate: (refused.startDate || null | appDate | iepIsolated) }
          }}
        </div>
      }
      @if (s.canRecord) {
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
          <h2 #top tabindex="-1">
            @if (s.status === 'Incomplete') {
              {{ 'iep.record.titles.Incomplete' | transloco }}
            } @else if (s.runningSince) {
              {{ 'iep.record.runningSince' | transloco: { at: (since() | iepIsolated) } }}
            } @else {
              {{ 'iep.record.savedForLater' | transloco }}
            }
          </h2>
          <app-session-status [status]="s.status" />
        </div>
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
        <section class="card about">
          <h2 class="card-title">{{ 'iep.record.about' | transloco }}</h2>
          <app-session-facts [session]="s" />
          @if (store.stepError(); as e) {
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
        <app-record-bar (undo)="undo()" (finish)="finish()" (toConflict)="changed()?.focus()" />
      } @else {
        <section class="card">
          <div class="title">
            <h2 #top class="card-title" tabindex="-1">
              {{ 'iep.record.titles.' + s.status | transloco }}
            </h2>
            <app-session-status [status]="s.status" />
          </div>
          @if (s.isContentHidden) {
            <p>{{ 'iep.record.hidden' | transloco }}</p>
          }
          @if (s.status === 'Incomplete' && store.missing().length) {
            <p>{{ 'iep.record.missing' | transloco }} {{ store.missing() | iepGaps }}</p>
          }
          @if (s.status === 'Complete') {
            <p>{{ 'iep.record.completeHint' | transloco }}</p>
          }
          <app-session-facts [session]="s" />
          @if (store.stepError(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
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
            <button
              class="start"
              matButton="filled"
              type="button"
              [disabled]="!!store.step()"
              (click)="start()"
            >
              <mat-icon svgIcon="play_arrow" aria-hidden="true" />
              {{ 'iep.record.start' | transloco }}
            </button>
          }
        </section>
        @if (!s.isContentHidden && hasRecord()) {
          <app-session-record-view class="view" [session]="s" />
        }
      }
    } @else {
      <app-page-header [title]="'iep.record.title' | transloco" />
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
      .alert {
        margin-block: 12px 0;
      }
      .line {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-block: -8px 8px;
      }
      .line h2 {
        flex: 1;
        min-inline-size: 0;
        margin: 0;
        font-size: 17px;
        line-height: 24px;
        color: var(--color-primary-ink);
      }
      .back {
        display: grid;
        place-items: center;
        inline-size: 44px;
        block-size: 44px;
        color: var(--color-primary);
      }
      .back mat-icon:dir(rtl) {
        transform: scaleX(-1);
      }
      .about {
        margin-block-start: 16px;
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
      .view {
        margin-block-start: 16px;
      }
      /* The bar stands at the end of the screen, not above the end of the page. */
      app-record-bar {
        margin-block-end: calc(-1 * var(--page-pad-block-end, 0px));
      }
    `,
  ],
})
export class SessionPage implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly dateText = appDateText();
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly words = resultWords();
  private readonly sheet = new PartDialog<FinishSheet, null, SheetResult>(FinishSheet);
  protected readonly store = inject(SessionRecordStore);

  /** From the route. */
  readonly id = input.required<string>();
  private readonly top = viewChild<ElementRef<HTMLElement>>('top');
  private readonly board = viewChild(SessionBoard);
  protected readonly changed = viewChild(SessionChanged);

  /** For who does not see the page: what was taken back, and when the connection goes and comes. A tap says nothing here. */
  protected readonly said = signal('');

  protected readonly hasRecord = computed(() => {
    const status = this.store.session()?.status;
    return status === 'Draft' || status === 'Incomplete' || status === 'Complete';
  });
  /** The time alone when it was today. */
  protected readonly since = computed(() => {
    const at = this.store.session()?.runningSince ?? null;
    const isToday = at && this.dateText(at) === this.dateText(new Date().toISOString());
    return this.dateText(at, isToday ? 'time' : 'datetime');
  });
  /** On a Planned session the board says what can be recorded once it is started. */
  protected readonly toRecord = computed(() =>
    this.store.board().filter((o) => !o.notRecordedBecause),
  );
  protected readonly back = computed(() => {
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
  }

  hasUnsavedChanges(): boolean {
    return this.store.isUnsaved() || this.sheet.hasUnsavedChanges();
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

  protected async start(): Promise<void> {
    if (await this.store.start()) this.toTop();
  }

  protected async undoStart(): Promise<void> {
    if (await this.store.undoStart()) this.toTop();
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

  protected undo(): void {
    const objective = this.store.undo();
    if (!objective) return;
    const now = this.store.record().results[objective.objectiveId];
    this.say('iep.record.said.undone', {
      objective: isolated(localText(this.language.code(), objective.performance)),
      result: this.words(now, objective),
    });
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
  private toTop(): void {
    afterNextRender(() => this.top()?.nativeElement.focus(), { injector: this.injector });
  }

  private say(key: string, params?: Record<string, string>): void {
    this.said.set(this.transloco.translate(key, params));
  }
}
