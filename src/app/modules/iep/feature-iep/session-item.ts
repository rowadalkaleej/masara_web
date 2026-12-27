import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, Tag, appDateText, localName } from '@shared';
import { IepSession } from '../data-access/session-models';
import { SessionPlace, SessionsStore } from '../data-access/sessions.store';
import { dayInWords } from '../ui/day-text';
import { IEP_STYLES, IepPersonPipe, isolated } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepSessionNamePipe } from '../ui/session-text';
import { DayField, schoolToday } from './day-field';
import { FormInPlace } from './form-in-place';

/** The id of the button that sets the day, or changes it. */
export const setDayId = (sessionId: string): string => `set-day-${sessionId}`;

/** One session, in the week or in the list of those without a day. Whoever may set days does it where it stands. */
@Component({
  selector: 'app-session-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    DayField,
    IepMinutesPipe,
    IepPersonPipe,
    IepSessionNamePipe,
    LocalNamePipe,
    MatButton,
    Tag,
  ],
  template: `
    @let s = session();
    @if (place() === 'week') {
      <strong #name tabindex="-1">{{ s.service | localName }}</strong>
      <span>{{ s | iepSessionName }}</span>
      <span class="muted">{{ s.provider | iepPerson }} · {{ s.minutes | iepMinutes }}</span>
    } @else {
      <span #name tabindex="-1">{{ s | iepSessionName }}</span>
    }
    @if (s.isMine) {
      <app-tag tone="primary">{{ 'iep.sessions.mine' | transloco }}</app-tag>
    }
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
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
        <div class="actions">
          <button matButton="filled" type="submit" [disabled]="store.busy()">
            {{ 'common.save' | transloco }}
          </button>
          @if (s.plannedDate) {
            <button matButton="outlined" type="button" [disabled]="store.busy()" (click)="clear()">
              {{ 'iep.sessions.clearDay' | transloco }}
            </button>
          }
          <button matButton type="button" [disabled]="store.busy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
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
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-block-start: 8px;
      }
    `,
  ],
  host: { '[class.in-list]': "place() === 'list'" },
})
export class SessionItem implements HasUnsavedChanges {
  private readonly dateText = appDateText();
  private readonly inWords = dayInWords();
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(SessionsStore);
  protected readonly today = schoolToday();

  readonly session = input.required<IepSession>();
  readonly place = input.required<SessionPlace>();
  readonly canSetDays = input.required<boolean>();
  /** With the session as it is now. It is told before the session leaves its place. */
  readonly saved = output<IepSession>();

  private readonly name = viewChild.required<ElementRef<HTMLElement>>('name');
  private readonly form = new FormInPlace<'day'>(() => this.name().nativeElement.focus());
  protected readonly buttonId = computed(() => setDayId(this.session().id));
  /** Only a Planned session gets another day. */
  protected readonly canSet = computed(
    () => this.canSetDays() && this.session().status === 'Planned',
  );
  protected readonly isOpen = computed(() => !!this.form.opened() && this.canSet());
  protected readonly error = computed(() => {
    const refusal = this.store.refusal();
    return refusal?.session.id === this.session().id ? refusal.key : null;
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
  }

  hasUnsavedChanges(): boolean {
    return this.isOpen() && this.day.dirty;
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
    this.store.setDay(this.session(), this.place(), day, {
      saved: (session) => {
        this.close();
        this.say(session);
        this.saved.emit(session);
      },
      refusedDay: ({ code, args }) => {
        this.day.setErrors({
          api: {
            code: code.replace('.', '.errors.'),
            args: {
              lastDay: isolated(this.dateText((args?.['lastDay'] as string) ?? null)),
              name: isolated((args?.['dayOffName'] as string) ?? ''),
            },
          },
        });
      },
    });
  }

  private say({ service, number, plannedDate }: IepSession): void {
    const lang = this.language.code();
    this.store.say(plannedDate ? 'iep.sessions.daySet' : 'iep.sessions.dayCleared', {
      service: isolated(localName(lang, service.nameAr, service.nameEn)),
      number,
      day: plannedDate && isolated(this.inWords(plannedDate, 'weekday')),
    });
  }
}
