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
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, LocalNamePipe } from '@shared';
import { NotHeldReason } from '../data-access/session-models';
import { blockedOf } from '../data-access/start-refusal';
import { TodaySession } from '../data-access/today-models';
import { TodayStore } from '../data-access/today.store';
import { FormInPlace } from '../feature-iep/form-in-place';
import { FROM_TODAY, openBoard } from '../feature-session/just-started';
import { NotHeldForm, NotHeldStep } from '../feature-session/not-held-form';
import { IepDayPipe } from '../ui/day-text';
import { IEP_STYLES, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepSessionNamePipe, InPlaceOf } from '../ui/session-text';
import { StartRefusalAlert } from '../ui/start-refusal';

/** `started`: it runs now. */
export type TodaySheetResult = 'started' | 'notHeld';

/** The details of a session in the Today list, with what can become of it. After a refusal the list is read again, and this follows it. */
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
    NotHeldForm,
    StartRefusalAlert,
    TranslocoPipe,
  ],
  providers: [{ provide: NotHeldStep, useExisting: forwardRef(() => TodaySheet) }],
  template: `
    @let s = shown().session;
    <h2 #title mat-dialog-title cdkFocusInitial tabindex="-1">
      <bdi>{{ shown().student | iepStudentName }}</bdi>
    </h2>
    <mat-dialog-content>
      <dl class="fields">
        <dt>{{ 'iep.today.service' | transloco }}</dt>
        <dd>
          {{ s.service | localName }} · {{ s | iepSessionName }}
          <app-in-place-of [session]="s" />
        </dd>
        <dt>{{ 'iep.record.plannedMinutes' | transloco }}</dt>
        <dd>{{ s.minutes | iepMinutes }}</dd>
        <dt>{{ 'iep.today.room' | transloco }}</dt>
        <dd>
          <bdi>{{ shown().room?.name ?? ('iep.classSchedule.noRoom' | transloco) }}</bdi>
        </dd>
        @if (s.needsRecording && s.plannedDate; as day) {
          <dt>{{ 'iep.sessions.plannedDate' | transloco }}</dt>
          <dd>
            {{ day | iepDay: 'dayOfWeek' }} <bdi>{{ day | appDate }}</bdi>
          </dd>
        }
      </dl>
      @if (refusal(); as r) {
        <app-start-refusal [refusal]="r" [from]="fromToday" />
      } @else {
        @for (reason of reasons(); track reason.key) {
          <app-start-refusal [refusal]="reason" />
        }
      }
      @if (now()) {
        @if (place.opened() && s.canMarkNotHeld) {
          <app-not-held-form
            class="form"
            (closed)="place.close()"
            (marked)="ref.close('notHeld')"
          />
        } @else {
          <div class="ways">
            @if (s.canStart) {
              <button
                class="start"
                matButton="filled"
                type="button"
                [disabled]="!!step()"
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
                [disabled]="!!step()"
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
                [disabled]="!!step()"
                (click)="place.open('notHeld')"
              >
                {{ 'iep.record.notHeld.open' | transloco }}
              </button>
            }
          </div>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.close' | transloco }}</button>
    </mat-dialog-actions>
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
      .ways {
        margin-block-start: 16px;
      }
      .ways {
        display: grid;
        gap: 16px;
      }
    `,
  ],
})
export class TodaySheet implements HasUnsavedChanges, NotHeldStep {
  private readonly router = inject(Router);
  private readonly store = inject(TodayStore);
  private readonly opened = inject<TodaySession>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<TodaySheet, TodaySheetResult>>(MatDialogRef);

  private readonly form = viewChild(NotHeldForm);
  private readonly notHeldButton = viewChild('notHeldButton', { read: ElementRef<HTMLElement> });
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly place = new FormInPlace<'notHeld'>(() =>
    (this.notHeldButton() ?? this.title()).nativeElement.focus(),
  );
  protected readonly fromToday = FROM_TODAY;

  readonly step = this.store.sending;
  /** Null once it is no longer in the list. */
  protected readonly now = computed(
    () =>
      this.store.day()?.sessions.find((one) => one.session.id === this.opened.session.id) ?? null,
  );
  protected readonly shown = computed(() => this.now() ?? this.opened);
  protected readonly refusal = computed(() => {
    const refusal = this.store.refusal();
    return refusal?.id === this.opened.session.id ? refusal : null;
  });
  /** What the list knows before anybody presses. */
  protected readonly reasons = computed(() =>
    (this.now()?.blockedBy ?? []).map((code) => blockedOf(code, this.shown().room)),
  );

  constructor() {
    this.store.refusal.set(null);
    // What was busy can be free by now.
    if (this.opened.blockedBy.length) this.store.load();
    // It left the list, or can no longer be marked. The form goes with that, and holds the dialog open no longer.
    effect(() => {
      const canMark = !!this.now()?.session.canMarkNotHeld;
      if (!canMark && untracked(this.place.opened)) untracked(() => this.place.close());
    });
    // Only the buttons close it over a reason that was chosen.
    effect(() => (this.ref.disableClose = !!this.place.opened()));
  }

  hasUnsavedChanges(): boolean {
    return !!this.form()?.hasUnsavedChanges();
  }

  markNotHeld(reason: NotHeldReason, text: string | null): Promise<boolean> {
    return this.store.markNotHeld(this.shown().session, reason, text);
  }

  protected async start(alreadyHeld: boolean): Promise<void> {
    const started = await this.store.start(this.shown().session, alreadyHeld);
    if (started?.runningSince) this.ref.close('started');
    else if (started) openBoard(this.router, started.id, FROM_TODAY);
  }
}
