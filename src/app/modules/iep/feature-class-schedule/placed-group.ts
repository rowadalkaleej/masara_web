import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { ApiError, BranchContextService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  LoadFailed,
  Loaded,
  LocalNamePipe,
  WaitsDirective,
  TextLangDirective,
  Sentence,
} from '@shared';
import {
  ScheduleGroupChoice,
  ScheduleGroupSession,
  ScheduleItem,
} from '../data-access/class-schedule-models';
import { ClassScheduleApi } from '../data-access/class-schedule.api';
import {
  CHANGED_MEANWHILE,
  ClassScheduleStore,
  scheduleErrorKey,
} from '../data-access/class-schedule.store';
import { IepStudentNamePipe, isolated, studentName } from '../ui/iep-ui';
import { IepRefusalParamsPipe } from '../ui/session-text';

/**
 * With whom a session of a group service is held together, and who can come to it. Each tap is saved at once, unlike the day and the Room
 * beside it.
 */
@Component({
  selector: 'app-placed-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepRefusalParamsPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatIcon,
    TranslocoPipe,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h3 #title tabindex="-1">{{ 'iep.classSchedule.group.title' | transloco }}</h3>
    @if (refusal(); as r) {
      <div class="alert alert-danger" role="alert">
        <app-sentence [key]="r.key" [params]="r | iepRefusalParams" />
      </div>
    }
    @if (choice.failed()) {
      <app-load-failed (retry)="choice.reload()" />
    } @else if (choice.value(); as c) {
      @if (c.members.length) {
        <ul>
          @for (one of all(); track one.sessionId) {
            <li>
              <span class="what">
                <bdi class="name">{{ one.student | iepStudentName }}</bdi>
                <span class="muted"
                  ><bdi>{{ one.service | localName }}</bdi></span
                >
              </span>
              @if (canChange()) {
                <button
                  type="button"
                  [appWaits]="waits()"
                  [attr.aria-label]="
                    'iep.classSchedule.group.remove'
                      | transloco
                        : {
                            student: (one.student | iepStudentName),
                            service: (one.service | localName),
                          }
                  "
                  (click)="leave(one)"
                >
                  <mat-icon svgIcon="close" aria-hidden="true" />
                </button>
              }
            </li>
          }
        </ul>
      }
      @if (canChange()) {
        @if (c.canJoin.length) {
          <h4>{{ 'iep.classSchedule.group.canJoin' | transloco }}</h4>
          @if (hasOtherRoom()) {
            <p class="muted">{{ 'iep.classSchedule.group.takesRoom' | transloco }}</p>
          }
          <ul>
            @for (one of c.canJoin; track one.sessionId) {
              <li>
                <span class="what">
                  <bdi class="name">{{ one.student | iepStudentName }}</bdi>
                  <span class="muted"
                    ><bdi>{{ one.service | localName }}</bdi></span
                  >
                  @if (one.groupId) {
                    <span class="muted" [id]="'other-' + one.sessionId">{{
                      'iep.classSchedule.group.inAnother' | transloco
                    }}</span>
                  }
                </span>
                <button
                  type="button"
                  [appWaits]="waits()"
                  [attr.aria-label]="
                    'iep.classSchedule.group.add'
                      | transloco
                        : {
                            student: (one.student | iepStudentName),
                            service: (one.service | localName),
                          }
                  "
                  [attr.aria-describedby]="one.groupId ? 'other-' + one.sessionId : null"
                  (click)="join(one)"
                >
                  <mat-icon svgIcon="add" aria-hidden="true" />
                </button>
              </li>
            }
          </ul>
        } @else if (!c.members.length) {
          <p class="muted">{{ 'iep.classSchedule.group.nobody' | transloco }}</p>
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 16px;
    }
    h3,
    h4 {
      margin: 0;
      font-size: 13px;
      font-weight: 500;
    }
    h4 {
      margin-block-start: 12px;
      color: var(--color-text-secondary);
    }
    p {
      margin: 4px 0 0;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-block: 4px;
      border-block-end: 1px solid var(--color-border);
    }
    .what {
      display: grid;
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    button {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 44px;
      block-size: 44px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-primary);
      cursor: pointer;
    }
    button[aria-disabled='true'] {
      border-color: transparent;
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
      cursor: default;
    }
  `,
})
export class PlacedGroup {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly api = inject(ClassScheduleApi);
  private readonly branchId = inject(BranchContextService).activeBranchId()!;
  private readonly language = inject(LanguageService);
  private readonly store = inject(ClassScheduleStore);
  private readonly transloco = inject(TranslocoService);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  readonly item = input.required<ScheduleItem>();
  /** Something else of the session is being saved. */
  readonly waits = input.required<boolean>();
  /** Something of the group is being saved, or no longer. */
  readonly saving = output<boolean>();

  protected readonly refusal = signal<{ key: string; args?: Record<string, unknown> } | null>(null);
  protected readonly choice = new Loaded<ScheduleGroupChoice>(() =>
    this.api.group(this.branchId, this.item()),
  );
  /** A group stays as it was on a day that has passed. */
  protected readonly canChange = computed(
    () => this.item().day >= (this.store.week()?.schedule.today ?? ''),
  );
  /** This session, and the others of its group. */
  protected readonly all = computed((): ScheduleGroupSession[] => {
    const { studentId, ...item } = this.item();
    const student = this.store.week()?.students.find((s) => s.id === studentId);
    const members = this.choice.value()?.members ?? [];
    return student ? [{ ...item, student }, ...members] : members;
  });
  protected readonly hasOtherRoom = computed(() =>
    this.choice.value()?.canJoin.some((one) => one.room?.id !== this.item().room?.id),
  );

  constructor() {
    // Whoever is on this day of the teacher can be in the group, or come to it.
    const day = computed(() =>
      (this.store.week()?.items ?? [])
        .filter((i) => i.day === this.item().day && i.teacherId === this.item().teacherId)
        .map((i) => `${i.sessionId} ${i.version} ${i.groupId}`)
        .sort()
        .join(),
    );
    effect(() => {
      day();
      untracked(() => this.choice.reload());
    });
  }

  protected join(one: ScheduleGroupSession): void {
    this.send(one, 'added', this.store.join(one, this.item()));
  }

  protected leave(one: ScheduleGroupSession): void {
    this.send(one, 'removed', this.store.leave(one, this.item()));
  }

  /** The button that was pressed goes. */
  private saved(): void {
    this.saving.emit(false);
    this.title().nativeElement.focus();
  }

  private send(
    { student }: ScheduleGroupSession,
    said: 'added' | 'removed',
    step: ReturnType<ClassScheduleStore['join']>,
  ): void {
    this.saving.emit(true);
    this.refusal.set(null);
    step.subscribe({
      next: () => {
        this.saved();
        const name = isolated(studentName(student, this.language.code()));
        void this.announcer.announce(
          this.transloco.translate(`iep.classSchedule.group.${said}`, { student: name }),
        );
      },
      error: (e: ApiError) => {
        this.saved();
        // It can be any of them that is no longer Planned.
        const key =
          e.code === 'iep.sessions.not_planned'
            ? 'iep.classSchedule.group.notPlanned'
            : scheduleErrorKey(e);
        this.refusal.set({ key, args: e.args });
        this.choice.reload();
        // When the session is gone after that, the dialog closes, and the page has to say why.
        this.store.refresh(e.status === 404 || key === CHANGED_MEANWHILE ? key : null);
      },
    });
  }
}
