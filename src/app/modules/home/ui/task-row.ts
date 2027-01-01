import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';
import { AppDatePipe, TextLangDirective, Sentence, unmarked } from '@shared';
import { HomeTask, TaskKind } from '../data-access/tasks';

const ICONS: Record<TaskKind, string> = {
  returnedSection: 'undo',
  fillSection: 'edit_note',
  rejectedObjective: 'undo',
  recordSession: 'event_note',
  finishSession: 'event_note',
  completeSession: 'event_note',
  moreSessions: 'event_note',
  reviewObjective: 'edit_note',
  objectiveWithoutSession: 'schedule',
  checkObjective: 'task_alt',
  enterMarks: 'edit_note',
  approveSheets: 'grading',
  approveYearResults: 'grading',
  branchWithoutManager: 'apartment',
  noHeadSupervisor: 'supervisor_account',
  branchWithoutSupervisor: 'supervisor_account',
  decideAppointment: 'supervisor_account',
  uncoveredCareTeam: 'diversity_3',
  answerQuestions: 'edit_note',
  doActivities: 'task_alt',
  readReport: 'summarize',
  publishReport: 'summarize',
};

/**
 * One task: icon, "what · about", the detail line, the due date (queue only) and one button that opens the right
 * screen. In the summary list (`compact`) the count replaces the due date and the whole row is the link.
 *
 * It is an item of a list (`role="list"` around it), and each of its parts a paragraph: a screen reader reads the texts of
 * `span`s beside each other as one word.
 */
@Component({
  selector: 'app-task-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButton,
    MatIcon,
    TranslocoPipe,
    AppDatePipe,
    TextLangDirective,
    Sentence,
  ],
  host: { role: 'listitem' },
  template: `
    @let t = task();
    <span class="dot" [class]="t.tone" aria-hidden="true"><mat-icon [svgIcon]="icon()" /></span>
    <div class="text">
      <p class="title">
        {{ titleKey() | transloco }}
        @if (about()) {
          <span class="about">· <app-sentence [names]="about()" /></span>
        }
      </p>
      <p class="detail">
        <bdi>{{ detail() }}</bdi>&ngsp;
        @if (t.note) {
          @if (detail()) {
            ·
          }
          <app-sentence [key]="t.note.key" [params]="t.note.params" />&ngsp;
        }
        @if (t.period; as p) {
          @if (detail() || t.note) {
            ·
          }
          <bdi>{{ p.from | appDate }}</bdi> – <bdi>{{ p.to | appDate }}</bdi>
        }
        @if (t.since) {
          · {{ 'home.notes.since' | transloco }} <bdi>{{ t.since | appDate }}</bdi>
        }
        @if (!compact() && t.due) {
          <span class="due-inline"> · {{ t.due | appDate }}</span>
        }
      </p>
      @if (t.reason) {
        <p class="reason">
          <bdi>{{ t.reason }}</bdi>
        </p>
      } @else if (t.reasonKey) {
        <p class="reason">{{ t.reasonKey | transloco }}</p>
      }
    </div>
    @if (compact()) {
      <p class="count" [class.plain]="t.tone === 'plain'">{{ t.count }}</p>
      <a
        class="go"
        [routerLink]="t.link"
        [fragment]="t.fragment"
        [queryParams]="t.queryParams"
        [attr.aria-label]="[titleKey() | transloco, plainAbout(), detail()].join(' ').trim()"
      >
        <mat-icon svgIcon="chevron_left" class="flip" />
      </a>
    } @else {
      <p class="due">{{ t.due ? (t.due | appDate) : ('home.groups.now' | transloco) }}</p>
      <a
        [matButton]="primary() ? 'filled' : 'outlined'"
        [class.gold]="primary()"
        [routerLink]="t.link"
        [fragment]="t.fragment"
        [queryParams]="t.queryParams"
        >{{ t.actionKey ?? 'home.actions.' + t.kind | transloco }}</a
      >
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-block: 12px;
      padding-inline: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    :host(:first-child) {
      border-block-start: 0;
    }
    p {
      margin: 0;
    }
    .dot {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 36px;
      block-size: 36px;
      border-radius: var(--radius-md);
      background: var(--color-primary-soft);
      color: var(--color-primary);
    }
    .dot.gold {
      background: var(--color-gold-soft);
      color: var(--color-gold-ink);
    }
    .dot.red {
      background: var(--color-danger-soft);
      color: var(--color-danger);
    }
    .text {
      flex: 1;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
    }
    .title {
      font-weight: 500;
    }
    .about {
      font-weight: 400;
    }
    .detail {
      font-size: 12px;
      color: var(--color-text-secondary);
    }
    /* A reason can be long: the page of the task has all of it. */
    .reason {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow-wrap: anywhere;
      font-size: 13px;
    }
    .due {
      inline-size: 6.5rem;
      font-size: 12px;
      color: var(--color-text-secondary);
      font-variant-numeric: tabular-nums;
    }
    .due-inline {
      display: none;
    }
    .count {
      min-inline-size: 32px;
      block-size: 28px;
      padding-inline: 8px;
      display: inline-grid;
      place-items: center;
      border-radius: var(--radius-sm);
      font-weight: 700;
      background: var(--color-gold-soft);
      color: var(--color-gold-ink);
      font-variant-numeric: tabular-nums;
    }
    .count.plain {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
    a[matButton] {
      min-inline-size: 7rem;
    }
    a.gold {
      --mat-button-filled-container-color: var(--color-gold);
      --mat-button-filled-label-text-color: var(--color-primary-ink);
    }
    .go {
      display: grid;
      place-items: center;
      inline-size: 32px;
      block-size: 32px;
      color: var(--color-text-secondary);
    }
    :host-context([dir='ltr']) .flip {
      transform: scaleX(-1);
    }
    @media (max-width: 760px) {
      .due {
        display: none;
      }
      .due-inline {
        display: inline;
      }
      a[matButton] {
        min-inline-size: 0;
      }
    }
  `,
})
export class TaskRow {
  private readonly language = inject(LanguageService);

  readonly task = input.required<HomeTask>();
  /** Summary list: count and chevron instead of due date and button. */
  readonly compact = input(false);
  /** The page's one gold button (design rules 6.1). */
  readonly primary = input(false);

  protected readonly icon = computed(() => ICONS[this.task().kind]);
  protected readonly titleKey = computed(
    () => this.task().titleKey ?? `home.tasks.${this.task().kind}`,
  );
  protected readonly about = computed(() => this.pick(this.task().about));
  protected readonly plainAbout = computed(() => unmarked(this.about()));
  protected readonly detail = computed(() => this.pick(this.task().detail).trim());

  private pick(value: { ar: string; en: string }): string {
    return this.language.code() === 'ar' ? value.ar : value.en;
  }
}
