import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError, BranchContextService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LoadFailed, Loaded, LocalNamePipe, localName } from '@shared';
import {
  ScheduleService,
  ScheduleStudent,
  ScheduleToPlace,
} from '../data-access/class-schedule-models';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import {
  CHANGED_MEANWHILE,
  ClassScheduleStore,
  scheduleErrorKey,
} from '../data-access/class-schedule.store';
import { IepDayPipe } from '../ui/day-text';
import {
  IepIsolatedPipe,
  IepPersonPipe,
  IepStudentNamePipe,
  isolated,
  studentName,
} from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import { IepRefusalParamsPipe } from '../ui/session-text';
import { PlannedCount } from './next-step';
import { ScheduleDays, dayOptionsOf } from './schedule-days';

const WEEK_OVER = 'iep.class_schedule.week_over';

/** The session that is shown, with its number among all that this dialog goes through. */
interface Shown {
  entry: ScheduleToPlace;
  student: ScheduleStudent;
  service: ScheduleService;
  at: number;
  total: number;
}

interface Refusal {
  key: string;
  args?: Record<string, unknown>;
  /** Null when it is about no session, but about the connection. */
  sessionServiceId: string | null;
}

/**
 * Goes through the sessions of the week that have no day, one at a time. Each tap on a day is saved at once. One that is left without a
 * day is only passed over here, and nobody is told of it.
 */
@Component({
  selector: 'app-remaining-days-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepDayPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepRefusalParamsPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    PlannedCount,
    ScheduleDays,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      {{ 'iep.classSchedule.nextStep.choose' | transloco }}
    </h2>
    <mat-dialog-content>
      @if (refusal(); as r) {
        <div class="alert alert-danger" role="alert">
          {{ r.key | transloco: (r | iepRefusalParams) }}
        </div>
      }
      @if (list.failed()) {
        <app-load-failed #now tabindex="-1" (retry)="retry()" />
      } @else if (shown(); as s) {
        <p class="muted">
          {{ 'iep.classSchedule.remaining.progress' | transloco: { at: s.at, total: s.total } }}
        </p>
        <h3 #now tabindex="-1">
          <bdi>{{ s.student | iepStudentName }}</bdi>
        </h3>
        <p>
          <strong>{{ s.service.service | localName }}</strong> ·
          <bdi>{{ s.service.substitute ?? s.service.teacher | iepPerson }}</bdi> ·
          {{ s.service.minutes | iepMinutes }}
        </p>
        @if (s.entry.suggestedDay; as day) {
          <p class="suggested">
            {{
              'iep.classSchedule.remaining.suggested'
                | transloco: { day: (day | iepDay: 'dayAndMonth' | iepIsolated) }
            }}
          </p>
        } @else {
          <p class="suggested">
            {{
              (hasFreeDay()
                ? 'iep.classSchedule.remaining.noSuggestion'
                : 'iep.classSchedule.remaining.noDay'
              ) | transloco
            }}
          </p>
        }
        @if (isApproved() && hasFreeDay()) {
          <p class="muted">{{ 'iep.classSchedule.session.countsAtOnce' | transloco }}</p>
        }
        @if (s.entry.suggestedDay) {
          <button
            matButton
            type="button"
            [attr.aria-expanded]="showsDays()"
            (click)="showsDays.set(!showsDays())"
          >
            {{ 'iep.classSchedule.remaining.another' | transloco }}
          </button>
        }
        @if (showsDays() || !s.entry.suggestedDay) {
          <app-schedule-days
            [days]="days()"
            [disabled]="isBusy()"
            (picked)="place(s.entry, $event)"
          />
        }
      } @else if (list.value(); as left) {
        <app-planned-count #now tabindex="-1" [placed]="placed()" [left]="left.length" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" class="close" mat-dialog-close [disabled]="saving()">
        {{ 'common.close' | transloco }}
      </button>
      @if (!list.failed() && shown(); as s) {
        <button
          matButton="outlined"
          disabledInteractive
          type="button"
          [disabled]="isBusy()"
          (click)="leave(s.entry)"
        >
          {{ 'iep.classSchedule.remaining.leave' | transloco }}
        </button>
        @if (s.entry.suggestedDay; as day) {
          <button
            matButton="filled"
            disabledInteractive
            type="button"
            [disabled]="isBusy()"
            (click)="place(s.entry, day)"
          >
            {{ 'iep.classSchedule.remaining.accept' | transloco }}
          </button>
        }
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
      overflow-wrap: anywhere;
    }
    .suggested {
      margin-block-start: 16px;
      font-weight: 500;
    }
    app-planned-count {
      display: block;
    }
    app-schedule-days {
      display: block;
      margin-block-start: 8px;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
    .close {
      margin-inline-end: auto;
    }
  `,
})
export class RemainingDaysDialog {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly api = inject(ClassScheduleApi);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<RemainingDaysDialog>>(MatDialogRef);
  private readonly store = inject(ClassScheduleStore);
  private readonly transloco = inject(TranslocoService);
  private readonly startDate = this.store.week()!.schedule.startDate;
  /** What is shown now: the name of the student, or the end. */
  private readonly now = viewChild<string, ElementRef<HTMLElement>>('now', { read: ElementRef });

  protected readonly list = new Loaded<ScheduleToPlace[]>(
    () => this.api.toPlace(this.branchId, this.startDate),
    () => this.next(),
  );
  /** Null before the first answer, and at the end. */
  protected readonly shown = signal<Shown | null>(null);
  protected readonly placed = signal(0);
  protected readonly saving = signal(false);
  protected readonly refusal = signal<Refusal | null>(null);
  protected readonly showsDays = signal(false);
  /** How many of each service were left without a day. */
  private readonly passed = new Map<string, number>();
  /** The dialog itself takes the focus when it opens. After that it goes to each session. */
  private movesFocus = false;

  /** What is offered is out of date until it was read again. */
  protected readonly isBusy = computed(() => this.saving() || this.list.loading());
  protected readonly isApproved = computed(() => this.store.week()?.schedule.state === 'Approved');
  protected readonly days = computed(() =>
    dayOptionsOf(this.store.week(), this.shown()?.entry.days),
  );
  protected readonly hasFreeDay = computed(() => this.days().some((d) => !d.isDisabled));

  constructor() {
    // The button that had the focus goes with the session.
    effect(() => {
      if (this.list.failed()) this.focusNow();
    });
    this.list.reload();
  }

  protected retry(): void {
    this.movesFocus = true;
    this.list.reload();
  }

  protected leave({ sessionServiceId }: ScheduleToPlace): void {
    if (this.isBusy()) return;
    this.passed.set(sessionServiceId, (this.passed.get(sessionServiceId) ?? 0) + 1);
    this.refusal.set(null);
    this.movesFocus = true;
    this.next();
  }

  protected place({ sessionServiceId }: ScheduleToPlace, day: string): void {
    if (this.isBusy()) return;
    this.busy(true);
    this.refusal.set(null);
    this.movesFocus = true;
    this.store.place(sessionServiceId, day).subscribe({
      next: () => {
        this.busy(false);
        this.placed.update((n) => n + 1);
        // Each place changes what is suggested for the others.
        this.list.reload();
      },
      error: (e: ApiError) => {
        this.busy(false);
        const key = scheduleErrorKey(e);
        if (e.code === WEEK_OVER) {
          this.store.refresh(key);
          this.ref.close();
          return;
        }
        const isAnswer = e.status >= 400 && e.status < 500;
        this.refusal.set({
          key,
          args: e.args,
          sessionServiceId: isAnswer ? sessionServiceId : null,
        });
        this.list.reload();
        this.store.refresh();
      },
    });
  }

  /** Shows the first session that was not passed over, or the end. */
  private next(): void {
    const list = this.list.value() ?? [];
    const services = new Map(
      this.store
        .week()
        ?.students.flatMap((student) =>
          student.services.map((service) => [service.id, { student, service }] as const),
        ),
    );
    const met = new Map<string, number>();
    const open = list.filter(({ sessionServiceId: id }) => {
      const before = met.get(id) ?? 0;
      met.set(id, before + 1);
      return services.has(id) && before >= (this.passed.get(id) ?? 0);
    });
    const id = open[0]?.sessionServiceId;
    const done = this.placed() + [...this.passed.values()].reduce((sum, n) => sum + n, 0);
    // One that was left took no day. So the next one of its service has the days of the first, and not those that count with it.
    const entry = list.find((e) => e.sessionServiceId === id);
    const of = id && services.get(id);
    const shown = entry && of ? { ...of, entry, at: done + 1, total: done + open.length } : null;

    const refused = this.refusal();
    if (refused?.sessionServiceId && refused.sessionServiceId !== id) {
      // Somebody else placed that one, so what was said of it would now stand at another student.
      this.refusal.set({ key: CHANGED_MEANWHILE, sessionServiceId: null });
    }
    this.showsDays.set(false);
    this.shown.set(shown);
    if (shown) this.announce(shown);
    this.focusNow();
  }

  private focusNow(): void {
    if (this.movesFocus) {
      afterNextRender(() => this.now()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  private announce({ student, service, at, total }: Shown): void {
    const lang = this.language.code();
    void this.announcer.announce(
      this.transloco.translate('iep.classSchedule.remaining.now', {
        student: isolated(studentName(student, lang)),
        service: isolated(localName(lang, service.service.nameAr, service.service.nameEn)),
        at,
        total,
      }),
    );
  }

  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
