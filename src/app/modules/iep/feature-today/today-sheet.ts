import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  forwardRef,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { IepSession, NotHeldReason } from '../data-access/session-models';
import { StartRefusal, blockedOf } from '../data-access/start-refusal';
import { TodayRow } from '../data-access/today-models';
import { TodayStore } from '../data-access/today.store';
import { FormInPlace } from '../feature-iep/form-in-place';
import { FROM_TODAY, openBoard } from '../feature-session/just-started';
import { NotHeldForm, NotHeldStep } from '../feature-session/not-held-form';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepStudentNamePipe, studentName } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepSessionNamePipe, InPlaceOf } from '../ui/session-text';
import { StartRefusalAlert } from '../ui/start-refusal';

/** `started`: it runs now. */
export type TodaySheetResult = 'started' | 'notHeld';

/**
 * The details of a row of the Today list, with what can become of it. A group starts as one, and what else there is to do is for each of its
 * students. After a refusal the list is read again, and this follows it.
 */
@Component({
  selector: 'app-today-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepDayPipe,
    IepMinutesPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    InPlaceOf,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
    NgTemplateOutlet,
    NotHeldForm,
    StartRefusalAlert,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
  ],
  providers: [{ provide: NotHeldStep, useExisting: forwardRef(() => TodaySheet) }],
  template: `
    @let row = shown();
    @let first = row.sessions[0];
    @let s = first.session;
    <h2 #title mat-dialog-title cdkFocusInitial tabindex="-1">
      @if (isGroup()) {
        {{ 'iep.group.title' | transloco }}
      } @else {
        <bdi>{{ first.student | iepStudentName }}</bdi>
      }
    </h2>
    <mat-dialog-content>
      <dl class="fields">
        @if (!isGroup()) {
          <dt>{{ 'iep.today.service' | transloco }}</dt>
          <dd>
            <bdi>{{ s.service | localName }}</bdi> · {{ s | iepSessionName }}
            <app-in-place-of [session]="s" />
          </dd>
          <dt>{{ 'iep.record.plannedMinutes' | transloco }}</dt>
          <dd>{{ s.minutes | iepMinutes }}</dd>
        }
        <dt>{{ 'iep.today.room' | transloco }}</dt>
        <dd>
          <bdi>{{ row.room?.name ?? ('iep.classSchedule.noRoom' | transloco) }}</bdi>
        </dd>
        @if (s.needsRecording && s.plannedDate; as day) {
          <dt>{{ 'iep.sessions.plannedDate' | transloco }}</dt>
          <dd>
            {{ day | iepDay: 'dayOfWeek' }} <bdi>{{ day | appDate }}</bdi>
          </dd>
        }
      </dl>
      @if (isGroup()) {
        <ul>
          @for (one of row.sessions; track one.session.id) {
            <li>
              <strong
                ><bdi>{{ one.student | iepStudentName }}</bdi></strong
              >
              <span
                ><bdi>{{ one.session.service | localName }}</bdi> ·
                {{ one.session | iepSessionName }} · {{ one.session.minutes | iepMinutes }}</span
              >
              <app-in-place-of [session]="one.session" />
              <ng-container
                [ngTemplateOutlet]="ways"
                [ngTemplateOutletContext]="{ $implicit: one }"
              />
            </li>
          }
        </ul>
      }
      @if (refusal(); as r) {
        <app-start-refusal [refusal]="r" [student]="whom(r)" [from]="fromToday" />
      } @else {
        @for (reason of reasons(); track $index) {
          <app-start-refusal [refusal]="reason" [student]="whom(reason)" />
        }
      }
      @if (now() && row.canStart && !place.opened()) {
        <button
          class="start"
          matButton="filled"
          type="button"
          [appWaits]="!!step()"
          (click)="start()"
        >
          <mat-icon svgIcon="play_arrow" aria-hidden="true" />
          {{ 'iep.record.start' | transloco }}
        </button>
      }
      @if (!isGroup()) {
        <ng-container [ngTemplateOutlet]="ways" [ngTemplateOutletContext]="{ $implicit: first }" />
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="!!step()">
        {{ 'common.close' | transloco }}
      </button>
    </mat-dialog-actions>

    <!-- What can become of one session, alone or in a group. -->
    <ng-template #ways let-one>
      @if (now()) {
        @if (place.opened() === one.session.id && one.session.canMarkNotHeld) {
          <app-not-held-form class="form" (closed)="place.close()" (marked)="marked()" />
        } @else if (!place.opened() && (one.session.canEnterAsHeld || one.session.canMarkNotHeld)) {
          <div class="ways" [class.beside]="isGroup()">
            @if (one.session.canEnterAsHeld) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="!!step()"
                (click)="enterAsHeld(one.session)"
              >
                {{ 'iep.record.alreadyHeld' | transloco }}
                @if (isGroup()) {
                  <span class="cdk-visually-hidden">{{ one.student | iepStudentName }}</span>
                }
              </button>
            }
            @if (one.session.canMarkNotHeld) {
              <button
                matButton="outlined"
                type="button"
                [id]="notHeldId(one.session.id)"
                [appWaits]="!!step()"
                (click)="openNotHeld(one.session.id)"
              >
                {{ 'iep.record.notHeld.open' | transloco }}
                @if (isGroup()) {
                  <span class="cdk-visually-hidden">{{ one.student | iepStudentName }}</span>
                }
              </button>
            }
          </div>
        }
      }
    </ng-template>
  `,
  styles: [
    IEP_STYLES,
    `
      /* For a thumb. */
      :host {
        --mat-button-filled-container-height: 64px;
        --mat-button-filled-label-text-size: 17px;
        --mat-button-outlined-container-height: 48px;
        --mat-button-text-container-height: 48px;
      }
      app-start-refusal,
      .form,
      .start,
      .ways {
        margin-block-start: 16px;
      }
      .start {
        inline-size: 100%;
      }
      .ways {
        display: grid;
        gap: 16px;
      }
      ul {
        list-style: none;
        margin: 16px 0 0;
        padding: 0;
      }
      li {
        display: grid;
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
        overflow-wrap: anywhere;
      }
      /* Those of a student stand beside each other, so that the list stays short. */
      .ways.beside {
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        gap: 8px;
        margin-block-start: 8px;
      }
    `,
  ],
})
export class TodaySheet implements HasUnsavedChanges, NotHeldStep {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly store = inject(TodayStore);
  private readonly opened = inject<TodayRow>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<TodaySheet, TodaySheetResult>>(MatDialogRef);

  private readonly form = viewChild(NotHeldForm);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  /** The session whose form was open last. */
  private marking = '';
  /** Opened with the id of the session. */
  protected readonly place = new FormInPlace<string>(() => {
    const button = this.host.nativeElement.querySelector<HTMLElement>(
      `[id="${this.notHeldId(this.marking)}"]`,
    );
    (button ?? this.title().nativeElement).focus();
  });
  protected readonly fromToday = FROM_TODAY;
  protected readonly notHeldId = (id: string): string => `not-held-${id}`;

  readonly step = this.store.sending;
  /** Null once it is no longer in the list. What is left of a group can be a single session. */
  protected readonly now = computed(() => {
    const rows = this.store.day()?.rows ?? [];
    const { groupId, sessions } = this.opened;
    const ids = new Set(sessions.map(({ session }) => session.id));
    return (
      rows.find((row) => !!groupId && row.groupId === groupId) ??
      rows.find((row) => row.sessions.some(({ session }) => ids.has(session.id))) ??
      null
    );
  });
  protected readonly shown = computed(() => this.now() ?? this.opened);
  /** Also when one student of it is all that the caller has left to start. */
  protected readonly isGroup = computed(() => !!this.shown().groupId);
  protected readonly refusal = computed(() => {
    const refusal = this.store.refusal();
    const { groupId, sessions } = this.opened;
    const ids = [groupId, ...sessions.map(({ session }) => session.id)];
    return refusal && ids.includes(refusal.id) ? refusal : null;
  });
  /** What the list knows before anybody presses. Of a group it is said of each student who is busy. */
  protected readonly reasons = computed((): StartRefusal[] => {
    const row = this.now();
    if (!row) return [];
    return row.blockedBy.flatMap((code) => {
      const reason = blockedOf(code, row.room);
      return row.groupId && code === 'iep.sessions.student_busy'
        ? row.sessions
            .filter((one) => one.blockedBy.includes(code))
            .map(({ student }) => ({ ...reason, studentId: student.id }))
        : [reason];
    });
  });

  constructor() {
    this.store.refusal.set(null);
    // What was busy can be free by now.
    if (this.opened.blockedBy.length) this.store.load();
    // It left the list, or can no longer be marked. The form goes with that, and holds the dialog open no longer.
    effect(() => {
      const rows = this.now()?.sessions ?? [];
      const id = untracked(this.place.opened);
      const canMark = rows.some(({ session }) => session.id === id && session.canMarkNotHeld);
      if (id && !canMark) untracked(() => this.place.close());
    });
    // Only the buttons close it over a reason that was chosen.
    staysOpenWhile(() => !!this.place.opened() || !!this.step());
  }

  hasUnsavedChanges(): boolean {
    return !!this.form()?.hasUnsavedChanges();
  }

  /** The name of whom of a group a refusal is about. A single session has it in the title. */
  protected whom({ studentId, id }: StartRefusal & { id?: string }): string | undefined {
    if (!this.isGroup()) return undefined;
    // Somebody can have joined since it was opened, and whom it is about can have left the list.
    const all = [...this.shown().sessions, ...this.opened.sessions];
    const one = all.find((s) => s.student.id === studentId || s.session.id === id);
    return one && studentName(one.student, this.language.code());
  }

  protected openNotHeld(id: string): void {
    this.marking = id;
    this.place.open(id);
  }

  markNotHeld(reason: NotHeldReason, text: string | null): Promise<boolean> {
    const one = this.shown().sessions.find(({ session }) => session.id === this.place.opened());
    return one ? this.store.markNotHeld(one.session, reason, text) : Promise.resolve(false);
  }

  /** The others of a group are still to be held. */
  protected marked(): void {
    if (this.isGroup()) this.place.close();
    else this.ref.close('notHeld');
  }

  protected async start(): Promise<void> {
    const { groupId, sessions } = this.shown();
    const isStarted = groupId
      ? await this.store.startGroup(groupId)
      : await this.store.start(sessions[0].session, false);
    if (isStarted) this.ref.close('started');
  }

  protected async enterAsHeld(session: IepSession): Promise<void> {
    const { groupId } = this.shown();
    const entered = await this.store.start(session, true);
    if (entered) openBoard(this.router, entered.id, groupId, FROM_TODAY);
  }
}
