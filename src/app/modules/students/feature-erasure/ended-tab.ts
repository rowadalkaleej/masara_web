import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { BranchContextService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  translationChanges,
  TextLangDirective,
} from '@shared';
import { firstValueFrom } from 'rxjs';
import { ErasureApi } from '../data-access/erasure.api';
import { EndedPeriodItem } from '../data-access/erasure.models';
import { ErasureDialogs } from '../ui/erasure-dialogs';
import { DayPipe } from '../ui/erasure-ui';
import { HoldDialog, HoldDialogData } from '../ui/hold-dialog';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe } from '../ui/student-ui';
import { ConfirmEraseDialog } from './confirm-erase-dialog';
import { ErasureStore } from './erasure.store';

/**
 * The students whose data was kept long enough. The administrator ticks whose data goes and confirms once; the store then
 * sends one request for each. Apart stand those on hold, and those of whom nobody knows from when their period counts.
 */
@Component({
  selector: 'app-ended-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    LocalNamePipe,
    DayPipe,
    StudentNamePipe,
    MatTooltip,
    DataTable,
    EmptyState,
    LoadFailed,
    StatusTag,
    MatButton,
    MatCheckbox,
    MatProgressBar,
    TextLangDirective,
  ],
  template: `
    @if (store.run(); as run) {
      <section class="card run">
        @if (run.running) {
          <mat-progress-bar
            mode="determinate"
            [value]="(run.done / run.total) * 100"
            [attr.aria-label]="'students.erasure.title' | transloco"
          />
          <p>{{ 'students.erasure.run.stay' | transloco }}</p>
        }
        <p role="status">
          {{ 'students.erasure.run.progress' | transloco: { done: run.done, total: run.total } }}
        </p>
        @if (!run.running) {
          <p>{{ 'students.erasure.run.erased' | transloco: { count: run.erased } }}</p>
          @if (run.refused.length) {
            <div class="refused">
              <p>
                {{ 'students.erasure.run.refused' | transloco: { count: run.refused.length } }}
              </p>
              <ul>
                @for (r of run.refused; track r.student.studentId) {
                  <li>
                    <bdi>{{ r.student | studentName }}</bdi>: {{ r.reasonKey | transloco }}
                  </li>
                }
              </ul>
            </div>
          }
          @if (run.unknown.length) {
            <div class="unknown">
              <p>
                {{ 'students.erasure.run.unknown' | transloco: { count: run.unknown.length } }}
              </p>
              <p>{{ 'students.erasure.run.noAnswer' | transloco }}</p>
              <ul>
                @for (s of run.unknown; track s.studentId) {
                  <li>
                    <bdi>{{ s | studentName }}</bdi>
                  </li>
                }
              </ul>
            </div>
          }
          @if (run.notReached) {
            <p>
              {{ 'students.erasure.run.notReached' | transloco: { count: run.notReached } }}
            </p>
          }
        }
      </section>
    }
    @if (list.failed()) {
      <app-load-failed (retry)="list.reload()" />
    } @else {
      <p>{{ 'students.erasure.ended.intro' | transloco }}</p>
      <div class="toolbar">
        <mat-checkbox
          [checked]="allChosen()"
          [indeterminate]="chosen().length > 0 && !allChosen()"
          [disabled]="!selectable().length || store.erasing()"
          (change)="chooseAll($event.checked)"
          >{{ 'students.erasure.ended.selectAll' | transloco }}</mat-checkbox
        >
        <button
          matButton="filled"
          type="button"
          disabledInteractive
          [disabled]="!!whyNot()"
          [matTooltip]="whyNot() ? (whyNot() | transloco) : ''"
          (click)="erase()"
        >
          {{ 'students.erasure.ended.erase' | transloco: { count: chosen().length } }}
        </button>
      </div>
      <app-data-table
        [name]="'students.erasure.tabs.ended' | transloco"
        [columns]="columns()"
        [items]="list.value()?.ended ?? []"
        [loading]="list.loading()"
        [paginated]="false"
        dataKey="studentId"
      >
        <ng-template #cell let-row let-column="column">
          @let s = asEnded(row);
          @switch (column.field) {
            @case ('select') {
              <mat-checkbox
                [checked]="ticked().has(s.studentId) && !s.hasOpenRequest"
                [disabled]="s.hasOpenRequest || store.erasing()"
                [aria-label]="
                  'students.erasure.ended.selectNamed' | transloco: { name: s | studentName }
                "
                (change)="choose(s, $event.checked)"
              />
            }
            @case ('name') {
              <div class="lines">
                <a [routerLink]="['/students', s.studentId]"
                  ><bdi>{{ s | studentName }}</bdi></a
                >
                <bdi dir="ltr" class="mono">{{ s.studentNumber }}</bdi>
                @if (s.hasOpenRequest) {
                  <span class="muted">{{ 'students.erasure.ended.openRequest' | transloco }}</span>
                }
              </div>
            }
            @case ('branch') {
              <bdi>{{ branchOf(s.branchId) | localName }}</bdi>
            }
            @case ('status') {
              <app-status-tag [status]="s.status" />
            }
            @case ('left') {
              <bdi class="day">{{ s.leftOn | day }}</bdi>
            }
            @case ('period') {
              <div class="lines">
                <span>{{ 'students.erasure.ended.periods.' + s.period | transloco }}</span>
                <bdi class="day">{{ s.endedOn | day }}</bdi>
              </div>
            }
            @case ('goes') {
              <div class="lines">
                @for (part of s.parts; track part) {
                  <span>{{ 'students.erasure.parts.' + part | transloco }}</span>
                }
              </div>
            }
            @case ('actions') {
              <button
                matButton="outlined"
                type="button"
                disabledInteractive
                [disabled]="store.erasing()"
                [matTooltip]="store.erasing() ? ('students.erasure.run.busy' | transloco) : ''"
                [attr.aria-label]="
                  'students.erasure.ended.holdNamed' | transloco: { name: s | studentName }
                "
                (click)="hold(s)"
              >
                {{ 'students.erasure.hold.action' | transloco }}
              </button>
            }
          }
        </ng-template>
        <app-empty-state empty [title]="'students.erasure.ended.empty' | transloco" />
      </app-data-table>
      @if (list.value(); as all) {
        @if (all.onHold.length) {
          <section class="card on-hold">
            <h2 class="card-title">{{ 'students.erasure.ended.onHold' | transloco }}</h2>
            <ul>
              @for (s of all.onHold; track s.studentId) {
                <li>
                  <a [routerLink]="['/students', s.studentId]"
                    ><bdi>{{ s | studentName }}</bdi></a
                  >
                  · {{ 'students.erasure.ended.periods.' + s.period | transloco }} ·
                  <bdi>{{ s.endedOn | day }}</bdi>
                </li>
              }
            </ul>
          </section>
        }
        @if (all.withoutDay.length) {
          <section class="card without-day">
            <h2 class="card-title">{{ 'students.erasure.ended.withoutDay' | transloco }}</h2>
            <p>{{ 'students.erasure.ended.withoutDayText' | transloco }}</p>
            <ul>
              @for (s of all.withoutDay; track s.studentId) {
                <li>
                  <a [routerLink]="['/students', s.studentId]"
                    ><bdi>{{ s | studentName }}</bdi></a
                  >
                  · <bdi dir="ltr" class="mono">{{ s.studentNumber }}</bdi> ·
                  {{ 'students.statuses.' + s.status | transloco }}
                  @if (s.lastLeftOn) {
                    · {{ 'students.erasure.ended.left' | transloco }}:
                    <bdi>{{ s.lastLeftOn | day }}</bdi>
                  }
                </li>
              }
            </ul>
          </section>
        }
      }
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    ul {
      margin: 0;
      padding-inline-start: 20px;
    }
    li {
      padding-block: 4px;
    }
    .toolbar {
      align-items: center;
      justify-content: space-between;
    }
    .card {
      margin-block-start: 16px;
    }
    .run {
      margin-block: 0 16px;
    }
    mat-progress-bar {
      margin-block-end: 12px;
    }
    .lines {
      display: grid;
      gap: 4px;
      justify-items: start;
      padding-block: 8px;
    }
    /* A day and the text of a button stay on one line. */
    .day,
    button {
      white-space: nowrap;
    }
  `,
})
export class EndedTab {
  private readonly api = inject(ErasureApi);
  private readonly branches = inject(BranchContextService).branches;
  private readonly dialogs = inject(ErasureDialogs);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly store = inject(ErasureStore);

  protected readonly list = new Loaded(() => this.api.endedPeriods());
  protected readonly ticked = signal<ReadonlySet<string>>(new Set());
  /** An open request comes first: the erasure would take the contact of who asked. */
  protected readonly selectable = computed(() =>
    (this.list.value()?.ended ?? []).filter((s) => !s.hasOpenRequest),
  );
  protected readonly chosen = computed(() =>
    this.selectable().filter((s) => this.ticked().has(s.studentId)),
  );
  protected readonly allChosen = computed(
    () => !!this.selectable().length && this.chosen().length === this.selectable().length,
  );

  /** Why nothing can be erased now, as the key of its text; empty when it can. */
  protected readonly whyNot = computed(() =>
    this.store.erasing()
      ? 'students.erasure.run.busy'
      : this.chosen().length
        ? ''
        : 'students.erasure.ended.chooseFirst',
  );

  protected readonly columns = computed<DataTableColumn[]>(() => {
    this.translations();
    const t = (key: string) => this.transloco.translate<string>(key);
    return [
      { field: 'select', header: t('students.erasure.ended.select'), width: '4rem' },
      { field: 'name', header: t('students.erasure.list.student'), isTitle: true },
      { field: 'branch', header: t('students.erasure.ended.branch') },
      { field: 'status', header: t('students.fields.status'), width: '8rem' },
      { field: 'left', header: t('students.erasure.ended.left') },
      { field: 'period', header: t('students.erasure.ended.period') },
      { field: 'goes', header: t('students.erasure.ended.goes') },
      { field: 'actions', header: t('common.actions'), numeric: true },
    ];
  });

  constructor() {
    // Not where a dialog or the run starts: this tab can have been left and opened again meanwhile.
    effect(() => {
      this.dialogs.closed();
      if (!this.store.running()) this.list.reload();
    });
  }

  protected asEnded(row: unknown): EndedPeriodItem {
    return row as EndedPeriodItem;
  }

  protected branchOf(id: string) {
    return this.branches().find((b) => b.id === id) ?? { nameAr: '—', nameEn: '—' };
  }

  protected choose(s: EndedPeriodItem, on: boolean): void {
    this.ticked.update((ids) => {
      const next = new Set(ids);
      if (on) next.add(s.studentId);
      else next.delete(s.studentId);
      return next;
    });
  }

  protected chooseAll(on: boolean): void {
    this.ticked.set(new Set(on ? this.selectable().map((s) => s.studentId) : []));
  }

  protected async erase(): Promise<void> {
    // A button that can be reached to read why it does nothing can be pressed too.
    if (this.whyNot()) return;
    const students = this.chosen();
    const isConfirmed = await firstValueFrom(
      this.dialogs.open<boolean, readonly EndedPeriodItem[]>(ConfirmEraseDialog, students),
    );
    if (!isConfirmed) return;
    this.ticked.set(new Set());
    void this.store.erase(students);
  }

  protected hold(s: EndedPeriodItem): void {
    if (this.store.erasing()) return;
    this.dialogs
      .open<boolean, HoldDialogData>(HoldDialog, {
        id: s.studentId,
        branchId: s.branchId,
        studentNumber: s.studentNumber,
        fullNameAr: s.nameAr,
        fullNameEn: s.nameEn,
      })
      .subscribe((placed) => {
        if (placed) this.notifications.success('students.erasure.hold.placed');
      });
  }
}
