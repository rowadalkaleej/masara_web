import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { EffectiveSettingsService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  formatAppDate,
  listText,
  localText,
  translationChanges,
} from '@shared';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { HistoryChange, HistoryItem, HistoryKind, HistoryValue } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { fieldText } from '../ui/setting-text';

const PAGE_SIZE = 10;
/** Texts that can be long. They are folded away. */
const LONG = new Set([
  'strengths',
  'needs',
  'familyPriorities',
  'studentViews',
  'condition',
  'criterion',
  'goal',
  'activities',
  'staffNote',
  'note',
  'sharedActivities',
  'behaviour',
  'replacementBehaviour',
  'whatToDo',
  'action',
  'instruction',
  'guidance',
  'participants',
  'attendees',
  'outcome',
  'notes',
  'recommendations',
  'view',
]);
/** What came or went as a whole: "from nothing to it" says no more than itself. */
const WHOLE = new Set([
  'objective',
  'points',
  'reason',
  'reasonCode',
  'how',
  'service',
  'provider',
  'sessionsPerWeek',
  'sessionMinutes',
  'mode',
  'accommodation',
  'placement',
  'sessionForm',
  'sessionForms',
  'classTimetable',
  'signedCopy',
  'heldOn',
  'attendees',
  'section',
  'reviewedOn',
  'recommendations',
  'decision',
  'view',
  'reviewFile',
]);
/** Names, a line for each. */
const NAMES = new Set(['points', 'subjects', 'sessionForms', 'strategies']);
/** Days of the calendar. A service without one has that of the IEP. */
const DAYS = new Set([
  'baselineOn',
  'startDate',
  'endDate',
  'expectedDate',
  'dueDate',
  'heldOn',
  'reviewedOn',
]);
/** They belong to a review, which the API names by its day alone. */
const OF_REVIEW = new Set(['reviewedOn', 'recommendations', 'reviewFile']);
/** They belong to a goal or a person within a review. The API always ends the name with the day of the review in brackets. */
const WITHIN_REVIEW = new Set(['decision', 'view']);
const REVIEW_DAY = /\((\d{4}-\d{2}-\d{2})\)$/;
/** What a new part or the activation brings, and what goes with one that is taken out, has no other side. */
const ONE_SIDED = /(Added|Removed|^Activated)$/;

/** What was done to the IEP, by whom and when, the newest first. It is read again after every change. */
@Component({
  selector: 'app-history-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepPersonPipe, LoadFailed, MatButton],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'iep.history.title' | transloco }}</h2>
      @if (lines(); as list) {
        <ol>
          @for (line of list; track line.item.id) {
            <li>
              <strong>{{ 'iep.history.kinds.' + line.item.kind | transloco }}</strong>
              <div class="muted">
                @if (line.item.by) {
                  {{ line.item.by | iepPerson }}
                } @else {
                  {{ 'iep.history.bySystem' | transloco }}
                }
                ·
                <bdi>{{ line.item.at | appDate: 'datetime' }}</bdi>
              </div>
              @for (c of line.changes; track $index) {
                @if (c.isLong && c.only) {
                  <details>
                    <summary>{{ c.label }}</summary>
                    <p class="text">
                      <bdi>{{ c.only }}</bdi>
                    </p>
                  </details>
                } @else if (c.isLong) {
                  <details>
                    <summary>{{ c.label }}</summary>
                    <dl class="fields">
                      <dt>{{ 'iep.history.before' | transloco }}</dt>
                      <dd class="text">
                        <bdi>{{ c.before }}</bdi>
                      </dd>
                      <dt>{{ 'iep.history.after' | transloco }}</dt>
                      <dd class="text">
                        <bdi>{{ c.after }}</bdi>
                      </dd>
                    </dl>
                  </details>
                } @else if (c.only) {
                  <div>
                    {{ c.label }}: <bdi>{{ c.only }}</bdi>
                  </div>
                } @else {
                  <div>
                    {{ c.label }}:
                    {{ 'iep.history.change' | transloco: { before: c.before, after: c.after } }}
                  </div>
                }
              }
            </li>
          }
        </ol>
      }
      @if (failed()) {
        <app-load-failed (retry)="read.next(wanted())" />
      } @else if (!items()) {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      } @else if (items()!.length < total()) {
        <button matButton="outlined" type="button" (click)="older()">
          {{ 'iep.history.older' | transloco }}
        </button>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: grid;
        gap: 4px;
        padding-block: 12px;
        overflow-wrap: anywhere;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      .muted {
        font-size: 13px;
      }
      summary {
        cursor: pointer;
      }
      details .fields {
        margin-block-start: 8px;
      }
    `,
  ],
})
export class HistoryCard {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly settings = inject(EffectiveSettingsService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly iepId = input.required<string>();
  /** Of the IEP: every edit gives it another one. */
  readonly version = input.required<number>();

  protected readonly items = signal<HistoryItem[] | null>(null);
  protected readonly total = signal(0);
  protected readonly failed = signal(false);
  /** The last page asked for. */
  protected readonly wanted = signal(1);
  protected readonly read = new Subject<number>();

  protected readonly lines = computed(() => {
    this.translations();
    return this.items()?.map((item) => ({
      item,
      changes: item.changes.map((c) => this.changeText(c, item.kind)),
    }));
  });

  constructor() {
    this.read
      .pipe(
        switchMap((page) => {
          this.wanted.set(page);
          this.failed.set(false);
          return this.api.history(this.iepId(), page, PAGE_SIZE).pipe(
            map((answer) => ({ page, answer })),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((read) => {
        this.failed.set(!read);
        if (!read) return;
        const { page, answer } = read;
        this.total.set(answer.totalCount);
        this.items.update((shown) => {
          if (page === 1 || !shown) return answer.items;
          // An edit since the page before moves its last line to this one.
          const known = new Set(shown.map((i) => i.id));
          return [...shown, ...answer.items.filter((i) => !known.has(i.id))];
        });
      });
    effect(() => {
      this.iepId();
      this.version();
      untracked(() => this.read.next(1));
    });
  }

  protected older(): void {
    this.read.next(this.wanted() + 1);
  }

  private changeText({ field, before, after, of: owner }: HistoryChange, kind: HistoryKind) {
    const label = this.t(`iep.history.fields.${field}`);
    // No subjects means all of them, so an accommodation that is edited can go from or to that.
    const isWhole =
      ONE_SIDED.test(kind) ||
      WHOLE.has(field) ||
      (field === 'subjects' && kind !== 'AccommodationChanged');
    const only = isWhole && !(before && after) ? (after ?? before) : null;
    return {
      only: only && this.valueText(field, only),
      label: owner ? `${label} · ${this.ownerText(field, owner)}` : label,
      isLong: LONG.has(field),
      before: this.valueText(field, before),
      after: this.valueText(field, after),
    };
  }

  /** What a change belongs to: a name in both languages, or a text that somebody wrote. */
  private ownerText(field: string, owner: HistoryValue): string {
    if (OF_REVIEW.has(field) && owner.value) return this.dateText(owner.value);
    const name = localText(this.language.code(), owner) || (owner.value ?? '—');
    return WITHIN_REVIEW.has(field)
      ? name.replace(REVIEW_DAY, (_, day: string) => `(${this.dateText(day)})`)
      : name;
  }

  /** A name in the language of the reader, or the value of a setting in words. */
  private valueText(field: string, value: HistoryValue | null): string {
    const lang = this.language.code();
    const name = localText(lang, value);
    if (name && NAMES.has(field)) return listText(name.split('\n'), lang);
    if (name) return name;
    if (DAYS.has(field) && value?.value) return this.dateText(value.value);
    return fieldText(field, value?.value ?? null, lang, this.t);
  }

  private dateText(day: string): string {
    return formatAppDate(day, 'date', {
      timeZone: this.settings.timeZone(),
      dateFormat: this.settings.dateFormat(),
      calendar: this.settings.calendar(),
    });
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);
}
