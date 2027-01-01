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
import { MatDialog } from '@angular/material/dialog';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  FILE_OPENINGS_DIALOG,
  FileOpeningsData,
  FileOpeningsDialog,
  GuardianNamePipe,
  LoadFailed,
  SectionTitle,
  appDateText,
  localText,
  translationChanges,
  TextLangDirective,
  Sentence,
  named,
  listNames,
} from '@shared';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { iepErrorKey } from '../data-access/iep.store';
import { HistoryChange, HistoryItem, HistoryKind, HistoryValue } from '../data-access/models';
import { IEP_STYLES, isolated } from '../ui/iep-ui';
import { discardCodeKey } from '../ui/report-title';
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
  'comment',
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
  'sessionsMoved',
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
  'endedOn',
  'cancelReason',
  'preparedFrom',
  'leftOutSessionService',
  'leftOutSupportService',
  'leftOutAccommodation',
  'leftOutSessionForm',
  'session',
  'notHeldReason',
  'sessionsNotHeld',
  'followUpCheckOn',
  'reportPeriod',
  'reviewFlag',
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
  'endedOn',
  'preparedFrom',
  'plannedDate',
  'followUpCheckOn',
]);
/** The API names a session by its service and its number: "Speech therapy (Mona), 3". */
const SESSION_NUMBER = /, (\d+)$/;
/** They are about one session, like a planned date, and their status is that of the session. */
const OF_SESSION = new Set<HistoryKind>([
  'SessionStarted',
  'SessionStartUndone',
  'SessionRecorded',
  'SessionSigned',
  'SessionCompleted',
  'SessionNotHeld',
  'SessionSetBack',
  'SubstituteChanged',
  'SessionGuardianViewChanged',
  'SessionChangeProposed',
  'SessionChangeAccepted',
  'SessionChangeApplied',
  'SessionChangeRejected',
  'SessionFileRequired',
  'SessionFileNoLongerRequired',
  'SessionFileRemovalProposed',
  'SessionFileRemoved',
  'SessionFileRemovalRejected',
  'SessionFileGuardianViewChanged',
]);
/** They belong to a review, which the API names by its day alone. */
const OF_REVIEW = new Set(['reviewedOn', 'recommendations', 'reviewFile']);
/** They belong to a goal or a person within a review. The API always ends the name with the day of the review in brackets. */
const WITHIN_REVIEW = new Set(['decision', 'view']);
const REVIEW_DAY = /\((\d{4}-\d{2}-\d{2})\)$/;
/** What a new part or the activation brings, or an objective that is worked on again, and what goes with one that is taken out, has no other side. */
const ONE_SIDED = /(Added|Removed|^Activated|^ObjectivesCarriedOver|^ObjectiveReopened)$/;
/** A new service has a line with its name, so the lines about it do not repeat it. */
const namesItself = ({ kind, changes }: HistoryItem): boolean =>
  /ServiceAdded$/.test(kind) && changes.some(({ field }) => field === 'service');
const withoutOwner = (change: HistoryChange): HistoryChange => ({ ...change, of: null });

/** "Speech therapy (Mona)" with each of its names marked for `app-sentence`. */
function marked(names: string): string {
  const both = /^(.+) \((.+)\)$/.exec(names);
  return both ? `${named(both[1])} (${named(both[2])})` : named(names);
}

/**
 * What was done to the IEP, by whom and when, the newest first. It is read again after every change. A print changes nothing, so it
 * has a log of its own, for who may print.
 */
@Component({
  selector: 'app-history-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    GuardianNamePipe,
    LoadFailed,
    MatButton,
    SectionTitle,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2 class="card-title" [appSectionTitle]="'iep.history.title' | transloco">
          {{ 'iep.history.title' | transloco }}
        </h2>
        @if (canPrint()) {
          <button matButton="outlined" type="button" (click)="showPrintings()">
            {{ 'iep.print.log.show' | transloco }}
          </button>
        }
      </div>
      @if (lines(); as list) {
        <ol>
          @for (line of list; track line.item.id) {
            <li>
              <strong>{{ 'iep.history.kinds.' + line.item.kind | transloco }}</strong>
              <div class="muted">
                @if (line.item.by || line.item.kind === 'ReportOpened') {
                  <!-- The system opens no report. -->
                  <bdi>{{ line.item.by | guardianName }}</bdi>&ngsp;
                } @else {
                  {{ 'iep.history.bySystem' | transloco }}
                }
                ·
                <bdi>{{ line.item.at | appDate: 'datetime' }}</bdi>
              </div>
              @if (line.item.kind === 'ObjectivesCarriedOver' && !line.changes.length) {
                <div>{{ 'iep.history.noObjectiveChosen' | transloco }}</div>
              }
              @for (c of line.changes; track $index) {
                @if (c.isLong && c.only) {
                  <details>
                    <summary><app-sentence [text]="c.label" /></summary>
                    <p class="text">
                      <app-sentence [names]="c.only" />
                    </p>
                  </details>
                } @else if (c.isLong) {
                  <details>
                    <summary><app-sentence [text]="c.label" /></summary>
                    <dl class="fields">
                      <dt>{{ 'iep.history.before' | transloco }}</dt>
                      <dd class="text">
                        <app-sentence [names]="c.before" />
                      </dd>
                      <dt>{{ 'iep.history.after' | transloco }}</dt>
                      <dd class="text">
                        <app-sentence [names]="c.after" />
                      </dd>
                    </dl>
                  </details>
                } @else if (c.only) {
                  <div>
                    <app-sentence [text]="c.label + ':'" />&ngsp;<app-sentence [names]="c.only" />
                  </div>
                } @else {
                  <div>
                    <app-sentence [text]="c.label + ':'" />&ngsp;<app-sentence
                      key="iep.history.change"
                      [params]="{ before: c.before, after: c.after }"
                    />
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
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();

  readonly iepId = input.required<string>();
  /** Of the IEP: every edit gives it another one. */
  readonly version = input.required<number>();
  /** Another number has it read again, after what does not give the IEP another version. */
  readonly readAgainOn = input(0);
  readonly canPrint = input.required<boolean>();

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
      changes: item.changes.map((c) =>
        this.changeText(namesItself(item) ? withoutOwner(c) : c, item.kind),
      ),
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
      this.readAgainOn();
      untracked(() => this.read.next(1));
    });
  }

  protected older(): void {
    this.read.next(this.wanted() + 1);
  }

  protected showPrintings(): void {
    const id = this.iepId();
    this.dialog.open<FileOpeningsDialog, FileOpeningsData>(FileOpeningsDialog, {
      ...FILE_OPENINGS_DIALOG,
      data: {
        fileName: null,
        titleKey: 'iep.print.log.title',
        noneKey: 'iep.print.log.none',
        load: () =>
          this.api
            .printings(id)
            .pipe(
              map((list) => list.map((p) => ({ openedBy: p.printedBy, openedAt: p.printedAt }))),
            ),
        errorKey: iepErrorKey,
      },
    });
  }

  private changeText({ field, before, after, of: owner }: HistoryChange, kind: HistoryKind) {
    const label = this.t(`iep.history.fields.${field}`);
    // No subjects means all of them, so an accommodation that is edited can go from or to that.
    const isWhole =
      ONE_SIDED.test(kind) ||
      WHOLE.has(field) ||
      (field === 'subjects' && kind !== 'AccommodationChanged');
    // The kind of a file never changes. It says which file a line is about.
    const only = field === 'fileKind' || (isWhole && !(before && after)) ? (after ?? before) : null;
    const isOfSession = OF_SESSION.has(kind) || field === 'plannedDate';
    const ownerName = owner && this.ownerText(field, owner);
    const inWords = (value: HistoryValue | null) => {
      if (kind === 'ReportDiscardedBySystem' && field === 'reasonCode') {
        return this.t(discardCodeKey(value?.value));
      }
      if (!isOfSession) return this.valueText(field, value);
      return field === 'status' && value?.value
        ? this.t(`iep.sessions.statuses.${value.value}`)
        : this.sessionText(this.valueText(field, value)) || this.valueText(field, value);
    };
    return {
      only: only && inWords(only),
      label: ownerName
        ? `${label} · ${(isOfSession && this.sessionText(ownerName)) || marked(ownerName)}`
        : label,
      isLong: LONG.has(field),
      before: inWords(before),
      after: inWords(after),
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

  /** "Speech therapy (Mona) · Session 3", with its names marked. Empty for what is no session. */
  private sessionText(name: string): string {
    const found = SESSION_NUMBER.exec(name);
    if (!found) return '';
    const session = this.t('iep.sessions.numberAlone', { number: found[1] });
    return `${marked(name.slice(0, found.index))} · ${session}`;
  }

  /** A name in the language of the reader, or the value of a setting in words. */
  private valueText(field: string, value: HistoryValue | null): string {
    const lang = this.language.code();
    const name = localText(lang, value);
    if (name && NAMES.has(field)) return listNames(name.split('\n'), lang);
    if (name) return name;
    if (DAYS.has(field) && value?.value) return this.dateText(value.value);
    // The first and the last day: 2026-01-01/2026-03-31.
    if (field === 'reportPeriod' && value?.value) {
      return value.value
        .split('/')
        .map((day) => isolated(this.dateText(day)))
        .join(' – ');
    }
    return fieldText(field, value?.value ?? null, lang, this.t);
  }

  private readonly t = (key: string, params?: Record<string, unknown>): string =>
    this.transloco.translate(key, params);
}
