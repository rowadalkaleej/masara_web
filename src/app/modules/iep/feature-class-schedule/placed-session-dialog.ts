import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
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
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, Loaded, LocalNamePipe } from '@shared';
import { Observable, of } from 'rxjs';
import {
  PRIORITIES,
  ScheduleChoice,
  ScheduleEdit,
  ScheduleItem,
  SchedulePlan,
} from '../data-access/class-schedule-models';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import { ClassScheduleStore, scheduleErrorKey } from '../data-access/class-schedule.store';
import { IepDayPipe } from '../ui/day-text';
import { IepIsolatedPipe, IepPersonPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';
import {
  IepRefusalParamsPipe,
  IepSessionNamePipe,
  SessionStatusTag,
  refusalParams,
} from '../ui/session-text';
import { PlacedGroup } from './placed-group';
import { problemKey, whyKey } from './schedule-ui';

/** What became of the session. */
export interface PlacedSessionResult {
  item: ScheduleItem;
  isRemoved: boolean;
}

const sessionsOf = (...codes: string[]) => codes.map((code) => `iep.sessions.${code}`);
/** Refusals that stand at the day and at the Room. Every other one stands on top. */
const OF_THE_DAY = new Set([
  ...sessionsOf('day_past', 'day_after_end', 'no_school_day', 'day_off'),
  ...sessionsOf('teacher_absent', 'teacher_full', 'student_full'),
  'iep.class_schedule.day_in_another_week',
]);
const OF_THE_ROOM = new Set(sessionsOf('room_full', 'room_not_offered'));

interface Refusal {
  at: 'day' | 'room' | 'top';
  key: string;
  args?: Record<string, unknown>;
}

/**
 * A session that stands in the week: everything the register leaves out, with another day, Room or priority for it, and the way out of
 * the week. What the person did not touch follows the newest that the week says.
 */
@Component({
  selector: 'app-placed-session-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    IepDayPipe,
    IepIsolatedPipe,
    IepMinutesPipe,
    IepPersonPipe,
    IepRefusalParamsPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatOption,
    MatSelect,
    PlacedGroup,
    RouterLink,
    SessionStatusTag,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title cdkFocusInitial tabindex="-1">
      @if (student(); as s) {
        <bdi>{{ s | iepStudentName }}</bdi>
      }
    </h2>
    @if (item(); as i) {
      <mat-dialog-content>
        @if (refusal(); as r) {
          @if (r.at === 'top') {
            <div class="alert alert-danger" role="alert">
              {{ r.key | transloco: (r | iepRefusalParams) }}
            </div>
          }
        }
        <p>
          <strong>{{ i.service | localName }}</strong> ·
          {{ { number: i.number, total: null } | iepSessionName }}
        </p>
        <p class="muted">
          <bdi>{{ teacher() | iepPerson }}</bdi>
          @if (i.isSubstitute) {
            ({{ 'iep.classSchedule.session.substitute' | transloco }})
          }
          · {{ i.minutes | iepMinutes }}
        </p>
        <p>
          <a [routerLink]="['/iep/students', i.studentId]" (click)="close()">{{
            'iep.classSchedule.session.toIeps' | transloco
          }}</a>
        </p>
        @if (i.problem) {
          <div class="alert alert-warning">{{ problemOf(i.problem) | transloco }}</div>
        }
        @if (i.status !== 'Planned') {
          <p class="locked">
            <app-session-status [status]="i.status" />
            {{ 'iep.classSchedule.session.locked' | transloco }}
            <a [routerLink]="['/iep/sessions', i.sessionId]" (click)="close()">{{
              'iep.classSchedule.session.toSession' | transloco
            }}</a>
          </p>
        }
        @if (canChange()) {
          @if (isApproved()) {
            <p>{{ 'iep.classSchedule.session.countsAtOnce' | transloco }}</p>
          } @else if (!i.isDraft) {
            <p>{{ 'iep.classSchedule.session.inForce' | transloco }}</p>
          }
          <fieldset [attr.aria-describedby]="refusal()?.at === 'day' ? 'day-refused' : null">
            <legend>{{ 'iep.classSchedule.session.day' | transloco }}</legend>
            @if (choices.failed()) {
              <app-load-failed (retry)="choices.reload()" />
            }
            <div class="days">
              @for (d of days(); track d.date) {
                <button
                  type="button"
                  [class.chosen]="d.date === day()"
                  [attr.aria-pressed]="d.date === day()"
                  [disabled]="d.isDisabled || saving()"
                  (click)="choose({ day: d.date })"
                >
                  {{ d.date | iepDay: 'dayOfWeek' }}
                  <small>{{ d.date | iepDay: 'shortDay' }}</small>
                  @if (d.why) {
                    <small>{{ d.why | transloco }}</small>
                  }
                </button>
              }
            </div>
            @if (refusal(); as r) {
              @if (r.at === 'day') {
                <div id="day-refused" class="error" role="alert">
                  {{ r.key | transloco: (r | iepRefusalParams) }}
                </div>
              }
            }
            @if (leavesGroup()) {
              <p class="muted">{{ 'iep.classSchedule.group.leaves' | transloco }}</p>
            }
            @if (staysInThePast()) {
              <p class="muted">{{ 'iep.classSchedule.session.fromPast' | transloco }}</p>
            }
          </fieldset>
          <app-form-field [label]="'iep.classSchedule.room' | transloco" for="place-room">
            <mat-form-field>
              <mat-select
                canSelectNullableOptions
                id="place-room"
                aria-labelledby="place-room-label"
                [aria-describedby]="roomError() ? 'room-refused' : ''"
                [value]="roomId()"
                [disabled]="staysInThePast() || saving()"
                (selectionChange)="choose({ roomId: $event.value })"
              >
                <mat-option [value]="null">{{ 'iep.classSchedule.noRoom' | transloco }}</mat-option>
                @for (room of rooms(); track room.id) {
                  <mat-option [value]="room.id" [disabled]="!!room.key">
                    @if (room.key) {
                      {{ room.key | transloco: { room: (room.name | iepIsolated) } }}
                    } @else {
                      <bdi>{{ room.name }}</bdi>
                    }
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
            @if (roomError(); as e) {
              <div id="room-refused" class="error" role="alert">
                {{ e.key | transloco: e.params }}
              </div>
            }
            @if (movesGroup()) {
              <p class="muted note">{{ 'iep.classSchedule.group.roomOfAll' | transloco }}</p>
            }
          </app-form-field>
          <app-form-field [label]="'iep.classSchedule.priority' | transloco" for="place-priority">
            <mat-form-field>
              <mat-select
                id="place-priority"
                aria-labelledby="place-priority-label"
                [value]="priority()"
                [disabled]="staysInThePast() || saving()"
                (selectionChange)="choose({ priority: $event.value })"
              >
                @for (p of priorities; track p) {
                  <mat-option [value]="p">{{
                    'iep.classSchedule.priorities.' + p | transloco
                  }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </app-form-field>
          @if (i.isGroupService && (i.groupId || !isPast())) {
            <app-placed-group [item]="i" [disabled]="saving()" (saving)="busy($event)" />
          }
        } @else {
          <dl>
            <dt>{{ 'iep.classSchedule.session.day' | transloco }}</dt>
            <dd>{{ i.day | iepDay: 'dayAndMonth' }}</dd>
            <dt>{{ 'iep.classSchedule.room' | transloco }}</dt>
            <dd>
              <bdi>{{ i.room?.name ?? ('iep.classSchedule.noRoom' | transloco) }}</bdi>
            </dd>
            <dt>{{ 'iep.classSchedule.priority' | transloco }}</dt>
            <dd>{{ 'iep.classSchedule.priorities.' + i.priority | transloco }}</dd>
          </dl>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (i.canRemove && store.canPlan()) {
          <button matButton type="button" class="remove" [disabled]="saving()" (click)="remove(i)">
            {{ 'iep.classSchedule.session.remove' | transloco }}
          </button>
        }
        <button matButton type="button" mat-dialog-close [disabled]="saving()">
          {{ (canChange() ? 'common.cancel' : 'common.close') | transloco }}
        </button>
        @if (canChange()) {
          <button matButton="filled" type="button" [disabled]="saving()" (click)="save(i)">
            {{ 'common.save' | transloco }}
          </button>
        }
      </mat-dialog-actions>
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    mat-form-field {
      inline-size: 100%;
    }
    app-form-field {
      display: block;
      margin-block-start: 16px;
    }
    fieldset {
      min-inline-size: 0;
      margin: 16px 0 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0 0 8px;
      font-size: 13px;
      font-weight: 500;
    }
    .days {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
      gap: 8px;
      margin-block-end: 8px;
    }
    .days button {
      display: grid;
      align-content: start;
      min-block-size: 64px;
      padding: 8px 4px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-weight: 500;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    .days small {
      font-size: 12px;
      line-height: 18px;
      font-weight: 400;
    }
    .days button:disabled {
      border-color: transparent;
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
      cursor: default;
    }
    .days button.chosen {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: #fff;
    }
    .error {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-danger);
    }
    .note {
      margin-block-start: 4px;
    }
    .locked {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    dl {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 8px 16px;
      margin: 16px 0 0;
    }
    dt {
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
    .remove {
      margin-inline-end: auto;
      --mat-button-text-label-text-color: var(--color-danger);
    }
  `,
})
export class PlacedSessionDialog {
  private readonly api = inject(ClassScheduleApi);
  private readonly paramsOf = refusalParams();
  private readonly ref =
    inject<MatDialogRef<PlacedSessionDialog, PlacedSessionResult>>(MatDialogRef);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  /** The id of the session. */
  private readonly sessionId = inject<string>(MAT_DIALOG_DATA);
  protected readonly store = inject(ClassScheduleStore);

  protected readonly priorities = PRIORITIES;
  protected readonly problemOf = problemKey;
  protected readonly saving = signal(false);
  protected readonly refusal = signal<Refusal | null>(null);
  /** Only what the person chose here. */
  private readonly chosen = signal<Partial<SchedulePlan>>({});

  protected readonly item = computed(() => {
    this.store.week();
    return this.store.item(this.sessionId);
  });
  protected readonly student = computed(() =>
    this.store.week()?.students.find((s) => s.id === this.item()?.studentId),
  );
  protected readonly teacher = computed(() =>
    this.store.week()?.teachers.find((t) => t.id === this.item()?.teacherId),
  );
  protected readonly isApproved = computed(() => this.store.week()?.schedule.state === 'Approved');
  protected readonly canChange = computed(() => !!this.item()?.canChange && this.store.canPlan());

  protected readonly choices = new Loaded<ScheduleChoice[]>(() => this.daysOfSession());
  protected readonly day = computed(() => this.chosen().day ?? this.item()?.day);
  protected readonly priority = computed(() => this.chosen().priority ?? this.item()?.priority);
  protected readonly roomId = computed(() => {
    const { roomId } = this.chosen();
    return roomId === undefined ? (this.item()?.room?.id ?? null) : roomId;
  });
  protected readonly days = computed(() => {
    const [choice] = this.choices.value() ?? [];
    const { startDate = '' } = this.store.week()?.schedule ?? {};
    return (this.store.week()?.days ?? [])
      .filter((d) => d.date >= startDate)
      .map(({ date }) => {
        const found = choice?.days.find((d) => d.date === date);
        return {
          date,
          isDisabled: !found || !!found.refusal,
          why: found?.refusal ? whyKey(found.refusal.code) : null,
          fullRoomIds: found?.fullRoomIds ?? [],
        };
      });
  });
  protected readonly isPast = computed(
    () => (this.item()?.day ?? '') < (this.store.week()?.schedule.today ?? ''),
  );
  /** Then nothing but another day can be chosen. */
  protected readonly staysInThePast = computed(
    () => this.isPast() && this.day() === this.item()?.day,
  );
  protected readonly leavesGroup = computed(
    () => !!this.item()?.groupId && this.day() !== this.item()?.day,
  );
  /** Another Room on the same day. */
  protected readonly movesGroup = computed(
    () =>
      !!this.item()?.groupId &&
      !this.leavesGroup() &&
      this.roomId() !== (this.item()?.room?.id ?? null),
  );
  private readonly fullRooms = computed(
    () => new Set(this.days().find((d) => d.date === this.day())?.fullRoomIds),
  );
  /** Those that can be chosen, with why one cannot. The one that the session has is there also when it was deactivated. */
  protected readonly rooms = computed(() => {
    const active = this.store.week()?.rooms ?? [];
    const own = this.item()?.room;
    const rooms = active.map(({ id, name }) => ({
      id,
      name,
      key: this.fullRooms().has(id) ? 'iep.classSchedule.roomFull' : null,
    }));
    return own && !active.some((r) => r.id === own.id)
      ? [...rooms, { id: own.id, name: own.name, key: 'iep.classSchedule.roomInactive' }]
      : rooms;
  });
  protected readonly roomError = computed(() => {
    const refusal = this.refusal();
    if (refusal?.at === 'room') return { key: refusal.key, params: this.paramsOf(refusal) };
    return this.fullRooms().has(this.roomId() ?? '')
      ? { key: 'iep.classSchedule.session.roomIsFull', params: {} }
      : null;
  });

  constructor() {
    // Another version can have another day, and then the others are free for it.
    const version = computed(() => this.item()?.version);
    effect(() => {
      version();
      untracked(() => this.choices.reload());
    });
    effect(() => {
      // Somebody else took it out of the week. The page says so.
      if (this.store.week() && !this.item() && !untracked(this.saving)) this.ref.close();
    });
  }

  protected choose(plan: Partial<SchedulePlan>): void {
    this.refusal.set(null);
    this.chosen.update((chosen) => ({ ...chosen, ...plan }));
  }

  protected close(): void {
    this.ref.close();
  }

  protected save(item: ScheduleItem): void {
    if (this.refusal()?.at !== 'room' && this.roomError()) return;
    const plan = { day: this.day()!, roomId: this.roomId(), priority: this.priority()! };
    if (
      plan.day === item.day &&
      plan.roomId === (item.room?.id ?? null) &&
      plan.priority === item.priority
    ) {
      this.ref.close();
      return;
    }
    this.send(
      () => this.store.change(item, plan),
      (saved) => ({ item: saved ?? item, isRemoved: false }),
    );
  }

  protected remove(item: ScheduleItem): void {
    this.send(
      () => this.store.remove(item),
      () => ({ item, isRemoved: true }),
    );
  }

  private send(
    step: () => Observable<ScheduleEdit>,
    result: (saved: ScheduleItem | null) => PlacedSessionResult,
  ): void {
    if (this.saving()) return;
    this.busy(true);
    this.refusal.set(null);
    step().subscribe({
      next: ({ item }) => this.ref.close(result(item)),
      error: (e: ApiError) => {
        this.busy(false);
        // Another Room is one for the whole group, and any of it can be the reason.
        const key =
          e.code === 'iep.sessions.not_planned' && this.item()?.groupId
            ? 'iep.classSchedule.group.notPlanned'
            : scheduleErrorKey(e);
        const at = OF_THE_DAY.has(e.code) ? 'day' : OF_THE_ROOM.has(e.code) ? 'room' : 'top';
        this.refusal.set({ at, key, args: e.args });
        this.choices.reload();
        // When the session is gone after that, this closes, and the page has to say why.
        const isKnown = at === 'top' && e.status >= 400 && e.status < 500;
        this.store.refresh(isKnown ? key : null);
      },
    });
  }

  private daysOfSession(): Observable<ScheduleChoice[]> {
    const item = this.item();
    return item && this.canChange()
      ? this.api.days(this.branchId, item.day, { sessionId: item.sessionId })
      : of([]);
  }

  protected busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
