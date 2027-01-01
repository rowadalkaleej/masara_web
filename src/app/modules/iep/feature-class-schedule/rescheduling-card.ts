import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoadFailed, Loaded, LocalNamePipe, TextLangDirective } from '@shared';
import { PRIORITIES } from '../data-access/class-schedule-models';
import { ReschedulingApi } from '../data-access/rescheduling.api';
import { IepCountPipe } from '../ui/count-text';
import { IepDayPipe } from '../ui/day-text';
import { IepStudentNamePipe } from '../ui/iep-ui';
import { ReschedulingReasons } from './rescheduling-reasons';

/** The sessions of the branch that need rescheduling, whatever their week, by priority. Without any there is nothing to see. */
@Component({
  selector: 'app-rescheduling-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepCountPipe,
    IepDayPipe,
    IepStudentNamePipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    ReschedulingReasons,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    @if (list.failed()) {
      <app-load-failed (retry)="list.reload()" />
    } @else if (list.value(); as items) {
      @if (items.length) {
        <section class="card" aria-labelledby="rescheduling-title">
          <div class="head">
            <h2 id="rescheduling-title" class="card-title">
              {{ 'iep.rescheduling.title' | transloco }}
            </h2>
            <span>{{ items.length | iepCount: 'iep.sessionCount' }}</span>
            <button matButton="outlined" type="button" (click)="opened.emit(null)">
              {{ 'iep.rescheduling.decide' | transloco }}
            </button>
          </div>
          <p class="muted">{{ 'iep.rescheduling.intro' | transloco }}</p>
          @for (group of groups(); track group.priority) {
            <h3>
              {{ 'iep.classSchedule.priority' | transloco }}:
              {{ 'iep.classSchedule.priorities.' + group.priority | transloco }}
            </h3>
            <ul>
              @for (i of group.items; track i.sessionId) {
                <li>
                  <button type="button" class="session" (click)="opened.emit(i.sessionId)">
                    <bdi class="student">{{ i.student | iepStudentName }}</bdi>
                    <span
                      ><bdi>{{ i.service | localName }}</bdi> ·
                      {{ i.day | iepDay: 'dayAndMonth' }}</span
                    >
                  </button>
                  <app-rescheduling-reasons [item]="i" />
                </li>
              }
            </ul>
          }
        </section>
      }
    }
  `,
  styles: `
    section {
      margin-block-end: 16px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    .head button {
      margin-inline-start: auto;
    }
    h2,
    p {
      margin: 0;
    }
    h3 {
      margin: 16px 0 0;
      font-size: 14px;
      line-height: 20px;
      font-weight: 700;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
      gap: 0 16px;
      padding-block: 8px;
      border-block-end: 1px solid var(--color-border);
    }
    .session {
      display: grid;
      align-content: center;
      min-block-size: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    .student {
      color: var(--color-primary);
      font-weight: 500;
      text-decoration: underline;
    }
  `,
})
export class ReschedulingCard {
  private readonly api = inject(ReschedulingApi);

  readonly branchId = input.required<string>();
  /** Something led here: this session opens by itself, once, or with `true` the first one. */
  readonly opensAt = input<string>();
  /** The session to begin with; null for the first one. */
  readonly opened = output<string | null>();

  protected readonly list = Loaded.following(() => this.api.list(this.branchId()));
  protected readonly groups = computed(() =>
    PRIORITIES.map((priority) => ({
      priority,
      items: (this.list.value() ?? []).filter((i) => i.priority === priority),
    })).filter((group) => group.items.length),
  );
  private wasOpened = false;

  constructor() {
    effect(() => {
      const [at, items] = [this.opensAt(), this.list.value()];
      if (!at || this.wasOpened || !items?.length) return;
      this.wasOpened = true;
      if (at === 'true') this.opened.emit(null);
      // Without it somebody decided on it meanwhile, and the first one would be of another student.
      else if (items.some((i) => i.sessionId === at)) this.opened.emit(at);
    });
  }

  reload(): void {
    this.list.reload();
  }
}
