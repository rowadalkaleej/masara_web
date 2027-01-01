import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  LocalNamePipe,
  Tag,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import { IepSession, SessionPlace } from '../data-access/session-models';
import { SessionsStore } from '../data-access/sessions.store';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { SessionLink } from '../ui/session-link';
import {
  IepRefusalParamsPipe,
  IepSessionNamePipe,
  SessionMark,
  refusalParams,
} from '../ui/session-text';
import { DayField, schoolToday } from './day-field';
import { FormInPlace } from './form-in-place';

/** The id of the button that sets the day, or changes it. */
export const setDayId = (sessionId: string): string => `set-day-${sessionId}`;

/**
 * One session, in the week or in the list of those without a day. It leads to its own page. Whoever may set days does it where it
 * stands.
 */
@Component({
  selector: 'app-session-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    DayField,
    IepMinutesPipe,
    IepPersonPipe,
    IepRefusalParamsPipe,
    IepSessionNamePipe,
    LocalNamePipe,
    MatButton,
    SessionLink,
    SessionMark,
    Tag,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @let s = session();
    @if (place() === 'week') {
      <strong #name tabindex="-1"
        ><bdi>{{ s.service | localName }}</bdi></strong
      >
      <app-session-link [session]="s" />
      <span class="muted"
        ><bdi>{{ s.provider | iepPerson }}</bdi> · {{ s.minutes | iepMinutes }}</span
      >
    } @else {
      <span #name tabindex="-1">
        <app-session-link [session]="s" />
      </span>
    }
    <app-session-mark [session]="s" />
    @if (s.heldDate && s.heldDate !== s.plannedDate) {
      <span class="muted"
        >{{ 'iep.record.heldDate' | transloco }}: <bdi>{{ s.heldDate | appDate }}</bdi></span
      >
    }
    @if (s.isMine) {
      <app-tag tone="information">{{ 'iep.sessions.mine' | transloco }}</app-tag>
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="e.key" [params]="e | iepRefusalParams" />
      </div>
    }
    @if (isOpen()) {
      <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
        <app-day-field
          [label]="'iep.sessions.plannedDate' | transloco"
          [inputId]="'planned-date-' + s.id"
          [control]="day"
          [min]="today()"
          [max]="store.lastDay()"
        />
        <div class="form-actions">
          <button matButton type="button" [appWaits]="isBusy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          @if (s.plannedDate) {
            <button matButton="outlined" type="button" [appWaits]="isBusy()" (click)="clear()">
              {{ 'iep.sessions.clearDay' | transloco }}
            </button>
          }
          <button matButton="filled" type="submit" [appWaits]="isBusy()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else if (canSet()) {
      <button matButton="outlined" type="button" [id]="buttonId()" (click)="open()">
        {{ (s.plannedDate ? 'iep.sessions.changeDay' : 'iep.sessions.setDay') | transloco }}
        <span class="cdk-visually-hidden"
          >{{ s.service | localName }}, {{ s | iepSessionName }}</span
        >
      </button>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        overflow-wrap: anywhere;
      }
      :host(.in-list) {
        flex-flow: row wrap;
        align-items: center;
        gap: 4px 12px;
      }
      .form,
      .alert {
        inline-size: 100%;
        margin: 4px 0;
      }
      app-day-field {
        display: block;
        max-inline-size: 16rem;
      }
      /* Beside each other the days are narrow. */
      .form-actions {
        flex-wrap: wrap;
      }
    `,
  ],
  host: { '[class.in-list]': "place() === 'list'" },
})
export class SessionItem implements HasUnsavedChanges {
  private readonly paramsOf = refusalParams();
  protected readonly store = inject(SessionsStore);
  protected readonly today = schoolToday();

  readonly session = input.required<IepSession>();
  readonly place = input.required<SessionPlace>();
  readonly canSetDays = input.required<boolean>();

  private readonly name = viewChild.required<ElementRef<HTMLElement>>('name');
  private readonly form = new FormInPlace<'day'>(() => this.name().nativeElement.focus());
  protected readonly buttonId = computed(() => setDayId(this.session().id));
  /** Only a Planned session gets another day. */
  protected readonly canSet = computed(
    () => this.canSetDays() && this.session().status === 'Planned',
  );
  protected readonly isOpen = computed(() => !!this.form.opened() && this.canSet());
  protected readonly isBusy = computed(() => !!this.store.saving());
  private readonly refusal = computed(() => {
    const refusal = this.store.refusal();
    return refusal?.session.id === this.session().id ? refusal : null;
  });
  /** A day that is refused is said at its field. The form is gone when the list was closed and opened again. */
  protected readonly error = computed(() => {
    const refusal = this.refusal();
    return refusal?.isOfTheDay && this.isOpen() ? null : refusal;
  });
  protected readonly day = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      ({ value }) =>
        value && value < this.today() ? { api: { code: 'iep.errors.sessions.day_past' } } : null,
    ],
  });

  constructor() {
    // The newest day, but for one that was typed and not saved.
    effect(() => {
      const { plannedDate } = this.session();
      untracked(() => {
        if (!this.day.dirty) this.day.reset(plannedDate ?? '');
      });
    });
    effect(() => {
      const refusal = this.refusal();
      if (!refusal?.isOfTheDay || !this.isOpen()) return;
      const api = { code: refusal.key, args: this.paramsOf(refusal) };
      untracked(() => this.day.setErrors({ api }));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.isOpen() && this.day.dirty;
  }

  /** Whether a typed day is lost when the session goes out of sight. One that is on its way is not. */
  losesDay(): boolean {
    return this.hasUnsavedChanges() && this.store.saving() !== this.session().id;
  }

  protected open(): void {
    this.store.refusal.set(null);
    this.day.reset(this.session().plannedDate ?? '');
    this.form.open('day');
  }

  protected close(): void {
    this.store.refusal.set(null);
    this.day.reset(this.session().plannedDate ?? '');
    this.form.close();
  }

  protected save(): void {
    if (this.day.value && this.day.value === this.session().plannedDate) {
      this.close();
      return;
    }
    this.day.updateValueAndValidity();
    this.day.markAsTouched();
    if (this.day.valid) this.send(this.day.value);
  }

  protected clear(): void {
    this.send(null);
  }

  private send(day: string | null): void {
    this.store.setDay(this.session(), this.place(), day);
  }
}
