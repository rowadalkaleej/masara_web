import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, BranchContextService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ListSelect,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  translationChanges,
  Skeleton,
  WaitsDirective,
  TextLangDirective,
  joinNames,
} from '@shared';
import { Observable, catchError, of, tap } from 'rxjs';
import {
  MasteryLevelItem,
  ScoreEntry,
  ScoreSheet,
  ScoreSheetAction,
  ScoreSheetSubject,
  ScoreStatus,
  SheetComponent,
} from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { termsOf } from '../ui/enrolment-dialogs';
import {
  CellValue,
  formatCell,
  inBounds,
  isSameValue,
  nextCell,
  parseCell,
} from '../ui/score-grid';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe, studentsErrorKey } from '../ui/student-ui';

const MAX_PERIODS = 4;

/** What was typed into a cell and is not saved: a text that is no mark stays a text. For a mastery level it is the id. */
type Edit = CellValue | string | null;
const isSameEdit = (a: Edit, b: Edit): boolean =>
  a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && isSameValue(a, b));

/**
 * Score entry (S14, S16): pick the year, term, group and grade subject; one row per enrolled student and one column
 * per component of that term (or a mastery level for layout C, per period). Keyboard entry: Enter and the arrows move
 * between cells; "غ"/"A" marks absent and "م"/"E" exempt. Save keeps a draft; submit sends it for approval; an
 * approver approves and publishes it to the parents. A teacher with `enter_assigned` sees only what they teach.
 */
@Component({
  selector: 'app-score-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    LocalNamePipe,
    StudentNamePipe,
    StatusTag,
    MatFormField,
    MatSelect,
    MatOption,
    MatButton,
    MatIcon,
    ListSelect,
    LoadFailed,
    Skeleton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'students.scores.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('students.noBranch' | transloco)"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.year' | transloco
        }}</span>
        <app-list-select
          inputId="score-year"
          [ngModel]="yearId()"
          (ngModelChange)="yearId.set($event)"
          [list]="years"
          [label]="'students.fields.year' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.scores.term' | transloco
        }}</span>
        <app-list-select
          inputId="score-term"
          [ngModel]="termId()"
          (ngModelChange)="termId.set($event)"
          [list]="terms"
          [label]="'students.scores.term' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.group' | transloco
        }}</span>
        <app-list-select
          inputId="score-group"
          [ngModel]="groupId()"
          (ngModelChange)="groupId.set($event)"
          [list]="groups"
          [label]="'students.fields.group' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.results.subject' | transloco
        }}</span>
        <app-list-select
          inputId="score-subject"
          [ngModel]="subjectId()"
          (ngModelChange)="subjectId.set($event)"
          [list]="subjects"
          [idOf]="subjectOf"
          [textOf]="subjectText"
          [label]="'students.results.subject' | transloco"
          [placeholder]="'common.choose' | transloco"
        />
      </div>
      @if (isLevels()) {
        <div class="filter">
          <span class="filter-label" aria-hidden="true">{{
            'students.scores.period' | transloco
          }}</span>
          <mat-form-field>
            <mat-select
              [ngModel]="period()"
              (ngModelChange)="period.set($event)"
              [aria-label]="'students.scores.period' | transloco"
              [placeholder]="'students.scores.period' | transloco"
            >
              @for (p of periods; track p) {
                <mat-option [value]="p">{{
                  'students.scores.periodN' | transloco: { n: p }
                }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      }
    </div>

    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }

    @if (sheet(); as s) {
      <section class="card">
        <header class="head">
          <div>
            <h2 class="card-title" id="score-sheet">
              <bdi>{{ s.scale.subjectNameAr }}</bdi> · <bdi>{{ s.scale.subjectNameEn }}</bdi>
            </h2>
            <p class="muted">
              {{ 'students.layouts.' + s.scale.layout | transloco }} ·
              {{
                'students.scores.maxPass'
                  | transloco: { max: s.scale.maxMark, pass: s.scale.passMark }
              }}
            </p>
          </div>
          @if (sheetStatus(); as st) {
            <app-status-tag [status]="st" />
          }
        </header>
        @if (!s.yearOpen) {
          <p class="alert alert-warning" role="status">
            {{ 'students.scores.yearClosed' | transloco }}
          </p>
        }
        @if (!isLevels() && !s.components.length) {
          <p class="muted">{{ 'students.scores.noComponents' | transloco }}</p>
        }
        <p class="muted">{{ 'students.scores.keyboardHint' | transloco }}</p>
        <div class="grid-frame">
          <table class="grid grid-table" aria-labelledby="score-sheet" #grid>
            <thead>
              <tr>
                <th scope="col">{{ 'students.fields.studentNumber' | transloco }}</th>
                <th scope="col">{{ 'students.fields.name' | transloco }}</th>
                @if (isLevels()) {
                  <th scope="col">{{ 'students.scores.level' | transloco }}</th>
                } @else {
                  @for (c of s.components; track c.id) {
                    <th scope="col">
                      <bdi>{{ c | localName }}</bdi>&ngsp;<span class="muted"
                        >/{{ c.maxMark }}</span
                      >
                    </th>
                  }
                }
              </tr>
            </thead>
            <tbody>
              @for (r of s.rows; track r.enrolmentId; let ri = $index) {
                <tr>
                  <td class="mono">
                    <bdi dir="ltr">{{ r.studentNumber }}</bdi>
                  </td>
                  <th scope="row">
                    <bdi>{{ r | studentName }}</bdi>
                  </th>
                  @if (isLevels()) {
                    <td>
                      <mat-form-field class="level">
                        <mat-select
                          [ngModel]="levelOf(r.enrolmentId)"
                          (ngModelChange)="setLevel(r.enrolmentId, $event)"
                          [disabled]="!editable()"
                          [aria-label]="
                            ('students.scores.level' | transloco) + ' ' + (r | studentName)
                          "
                        >
                          <mat-option [value]="null">—</mat-option>
                          @for (l of levels(); track l.id) {
                            <mat-option [value]="l.id"
                              ><bdi>{{ l | localName }}</bdi></mat-option
                            >
                          }
                        </mat-select>
                      </mat-form-field>
                    </td>
                  } @else {
                    @for (c of s.components; track c.id; let ci = $index) {
                      <td>
                        <input
                          class="cell"
                          [class.bad]="!cellOk(r.enrolmentId, c)"
                          [attr.data-cell]="ri + ':' + ci"
                          [value]="cellText(r.enrolmentId, c.id)"
                          [readOnly]="!editable()"
                          [attr.aria-label]="(c | localName) + ' ' + (r | studentName)"
                          [attr.aria-invalid]="!cellOk(r.enrolmentId, c)"
                          inputmode="decimal"
                          dir="ltr"
                          (change)="typed(r.enrolmentId, c.id, $any($event.target).value)"
                          (keydown)="move($event, ri, ci, s.rows.length, s.components.length)"
                        />
                      </td>
                    }
                  }
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="2 + (isLevels() ? 1 : s.components.length)" class="muted">
                    {{ 'students.scores.noStudents' | transloco }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="form-actions">
          @if (editable()) {
            <button
              matButton="outlined"
              type="button"
              (click)="save()"
              [notNow]="!dirty() && 'common.nothingToSave'"
              [appWaits]="waits()"
            >
              <mat-icon svgIcon="save" /> {{ 'common.save' | transloco }}
            </button>
            <button
              matButton="outlined"
              type="button"
              (click)="act('Submit')"
              [notNow]="dirty() && 'students.scores.saveFirst'"
              [appWaits]="waits()"
            >
              <mat-icon svgIcon="send" /> {{ 'students.scores.submit' | transloco }}
            </button>
          }
          @if (s.canApprove) {
            <button
              matButton="outlined"
              type="button"
              (click)="act('Approve')"
              [notNow]="dirty() && 'students.scores.saveFirst'"
              [appWaits]="waits()"
            >
              <mat-icon svgIcon="verified" /> {{ 'students.scores.approve' | transloco }}
            </button>
            <button
              matButton="filled"
              type="button"
              (click)="act('Publish')"
              [notNow]="dirty() && 'students.scores.saveFirst'"
              [appWaits]="waits()"
            >
              <mat-icon svgIcon="campaign" /> {{ 'students.scores.publish' | transloco }}
            </button>
          }
        </div>
      </section>
    } @else if (reading.failed()) {
      <app-load-failed (retry)="reading.reload()" />
    } @else if (reading.loading() || subjects.loading()) {
      <app-skeleton kind="list" />
    } @else {
      <p class="muted">{{ 'students.scores.pick' | transloco }}</p>
    }
  `,
  styles: `
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .grid th,
    .grid td {
      border: 1px solid var(--color-border);
      padding: 4px 8px;
      text-align: start;
    }
    .cell {
      inline-size: 5.5rem;
      padding: 6px;
      border: 1px solid var(--color-border-strong);
      border-radius: 4px;
      font: inherit;
    }
    .cell:focus-visible {
      outline: 2px solid var(--color-primary);
    }
    .cell.bad {
      border-color: var(--color-danger);
      background: var(--color-danger-soft);
    }
    .level {
      min-inline-size: 12rem;
    }
  `,
})
export class ScoreSheetPage {
  private readonly api = inject(StudentsApi);
  private readonly context = inject(BranchContextService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly notifications = inject(NotificationService);
  private readonly gridRef = viewChild<ElementRef<HTMLTableElement>>('grid');

  protected readonly branch = this.context.activeBranch;
  protected readonly periods = Array.from({ length: MAX_PERIODS }, (_, i) => i + 1);
  protected readonly yearId = signal('');
  protected readonly termId = signal('');
  protected readonly groupId = signal('');
  protected readonly subjectId = signal('');
  protected readonly period = signal(1);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Which sheet is chosen. */
  private readonly chosen = computed(() =>
    [
      ...[this.groupId(), this.termId(), this.subject()?.scale.gradeSubjectId],
      this.isLevels() && this.period(),
    ].join('|'),
  );
  /** Edits not yet saved: enrolment → component (or "level") → value. They belong to the sheet, and go away with it. */
  private readonly edits = linkedSignal<string, ReadonlyMap<string, Edit>>({
    source: this.chosen,
    computation: () => new Map(),
  });
  /** What is being saved of which sheet, until that is read again. The marks that it shows are the old ones until then. */
  private sent: { of: string; edits: ReadonlyMap<string, Edit> } | null = null;
  protected readonly dirty = computed(() => this.edits().size > 0);

  protected readonly years = Loaded.now(() => this.api.years());
  protected readonly terms = Loaded.following(() => termsOf(this.api, this.yearId()));
  protected readonly groups = Loaded.following(() => {
    const [branchId, yearId] = [this.context.activeBranchId(), this.yearId()];
    return branchId && yearId ? this.api.groups(branchId, yearId) : null;
  });
  protected readonly subjects = Loaded.following(() => {
    const [groupId, termId] = [this.groupId(), this.termId()];
    return groupId && termId ? this.api.sheetSubjects(groupId, termId) : null;
  });
  protected readonly subjectOf = (s: ScoreSheetSubject) => s.scale.gradeSubjectId;
  protected readonly subjectText = (s: ScoreSheetSubject) => {
    this.translations();
    const name = joinNames([s.scale.subjectNameAr, s.scale.subjectNameEn], ' / ');
    return s.canEnter ? name : `${name} (${this.transloco.translate('students.scores.readOnly')})`;
  };
  protected readonly levels = toSignal(
    this.api.masteryLevels().pipe(catchError(() => of([] as MasteryLevelItem[]))),
    { initialValue: [] as MasteryLevelItem[] },
  );
  /** The chosen subject, once it is known that the group has it in this term. */
  private readonly subject = computed(
    () => this.subjects.value()?.find((s) => this.subjectOf(s) === this.subjectId()) ?? null,
  );
  protected readonly isLevels = computed(() => this.subject()?.scale.layout === 'MasteryLevels');

  protected readonly reading = Loaded.following(() => {
    const [groupId, termId] = [this.groupId(), this.termId()];
    const gradeSubjectId = this.subject()?.scale.gradeSubjectId;
    const period = this.isLevels() ? this.period() : null;
    return groupId && termId && gradeSubjectId
      ? this.api
          .sheet({ groupId, termId, gradeSubjectId, period })
          .pipe(tap((sheet) => this.settle(sheet)))
      : null;
  });
  protected readonly sheet = this.reading.value;
  /** Nothing is sent before the last answer is there, and the sheet that it changed. */
  protected readonly waits = computed(() => this.busy() || this.reading.loading());

  protected readonly editable = computed(() => {
    const s = this.sheet();
    return !!s && s.canEnter && s.yearOpen;
  });

  /** The sheet's overall state: the lowest status of its entries, "Published" when all were published. */
  protected readonly sheetStatus = computed(() => {
    const s = this.sheet();
    if (!s) return null;
    const cells: { status: ScoreStatus | null; publishedAt: string | null }[] = s.rows.flatMap(
      (r): { status: ScoreStatus | null; publishedAt: string | null }[] =>
        r.level ? [r.level] : r.marks,
    );
    const statuses = cells.map((c) => c.status).filter((x): x is NonNullable<typeof x> => !!x);
    if (!statuses.length) return null;
    if (cells.every((c) => c.publishedAt)) return 'Published';
    for (const st of ['Draft', 'Submitted', 'Approved'] as const)
      if (statuses.includes(st)) return st;
    return null;
  });

  constructor() {
    effect(() => {
      const years = this.years.value() ?? [];
      const active = years.find((y) => y.status === 'Active') ?? years[0];
      if (active && !this.yearId()) this.yearId.set(active.id);
    });
    effect(() => {
      const terms = this.terms.value() ?? [];
      const t = terms.find((x) => x.status === 'Active') ?? terms[0];
      if (t && !terms.some((x) => x.id === this.termId())) this.termId.set(t.id);
    });
    effect(() => {
      const subjects = this.subjects.value();
      if (!subjects) return;
      if (!subjects.some((s) => s.scale.gradeSubjectId === this.subjectId())) {
        this.subjectId.set(
          subjects.find((s) => s.canEnter)?.scale.gradeSubjectId ??
            subjects[0]?.scale.gradeSubjectId ??
            '',
        );
      }
    });
  }

  private key(enrolmentId: string, componentId: string): string {
    return `${enrolmentId}|${componentId}`;
  }

  private saved(
    enrolmentId: string,
    componentId: string,
    sheet: ScoreSheet | null = this.sheet(),
  ): CellValue {
    const cell = sheet?.rows
      .find((r) => r.enrolmentId === enrolmentId)
      ?.marks.find((m) => m.componentId === componentId);
    return {
      mark: cell?.mark ?? null,
      isAbsent: cell?.isAbsent ?? false,
      isExempt: cell?.isExempt ?? false,
    };
  }

  protected cellText(enrolmentId: string, componentId: string): string {
    const edit = this.edits().get(this.key(enrolmentId, componentId));
    if (typeof edit === 'string') return edit;
    return formatCell(
      (edit as CellValue | undefined) ?? this.saved(enrolmentId, componentId),
      this.language.code(),
    );
  }

  protected cellOk(enrolmentId: string, c: SheetComponent): boolean {
    const edit = this.edits().get(this.key(enrolmentId, c.id));
    if (typeof edit === 'string') return false;
    return inBounds((edit as CellValue | undefined) ?? this.saved(enrolmentId, c.id), c.maxMark);
  }

  protected typed(enrolmentId: string, componentId: string, text: string): void {
    const value = parseCell(text);
    const saved = this.saved(enrolmentId, componentId);
    this.edit(
      this.key(enrolmentId, componentId),
      value === 'invalid' ? text : value,
      value !== 'invalid' && isSameValue(value, saved),
    );
  }

  /**
   * What is the same as the saved one is no change, as after a walk through the cells with the arrow keys. Of a mark that is being saved
   * the old one is a change again.
   */
  private edit(key: string, value: Edit, isSaved: boolean): void {
    const next = new Map(this.edits());
    if (isSaved && !this.sentNow()?.has(key)) next.delete(key);
    else next.set(key, value);
    this.edits.set(next);
  }

  private sentNow(): ReadonlyMap<string, Edit> | null {
    return this.sent?.of === this.chosen() ? this.sent.edits : null;
  }

  /** Once the marks are known: what was typed stays, except what was sent and not changed since, and what is the saved mark now. */
  private settle(sheet: ScoreSheet): void {
    const sent = this.sentNow();
    this.sent = null;
    // Without a way to save them they would only be in the way of an approval.
    const canKeep = sheet.canEnter && sheet.yearOpen;
    const left = [...this.edits()].filter(([key, value]) => {
      const [enrolmentId, componentId] = key.split('|');
      const saved =
        componentId === 'level'
          ? this.savedLevel(enrolmentId, sheet)
          : this.saved(enrolmentId, componentId, sheet);
      const wasSent = !!sent?.has(key) && isSameEdit(sent.get(key)!, value);
      return canKeep && !wasSent && !isSameEdit(value, saved);
    });
    this.edits.set(new Map(left));
  }

  protected levelOf(enrolmentId: string): string | null {
    const edit = this.edits().get(this.key(enrolmentId, 'level'));
    return edit !== undefined ? (edit as string | null) : this.savedLevel(enrolmentId);
  }

  private savedLevel(enrolmentId: string, sheet: ScoreSheet | null = this.sheet()): string | null {
    const row = sheet?.rows.find((r) => r.enrolmentId === enrolmentId);
    return row?.level?.masteryLevelId ?? null;
  }

  protected setLevel(enrolmentId: string, id: string | null): void {
    this.edit(this.key(enrolmentId, 'level'), id, id === this.savedLevel(enrolmentId));
  }

  protected move(event: KeyboardEvent, row: number, col: number, rows: number, cols: number): void {
    const target = nextCell(row, col, event.key, this.language.dir(), rows, cols);
    if (!target) return;
    event.preventDefault();
    (event.target as HTMLInputElement).dispatchEvent(new Event('change'));
    const cell = this.gridRef()?.nativeElement.querySelector<HTMLInputElement>(
      `[data-cell="${target.row}:${target.col}"]`,
    );
    cell?.focus();
    cell?.select();
  }

  protected save(): void {
    const s = this.sheet();
    if (!s || this.waits()) return;
    const entries: ScoreEntry[] = [];
    for (const [key, value] of this.edits()) {
      const [enrolmentId, componentId] = key.split('|');
      if (typeof value === 'string') {
        this.error.set('students.scores.fixCells');
        return;
      }
      if (componentId === 'level') {
        entries.push({
          enrolmentId,
          componentId: null,
          mark: null,
          isAbsent: false,
          isExempt: false,
          masteryLevelId: value as string | null,
        });
      } else {
        const v = value as CellValue;
        const max = s.components.find((c) => c.id === componentId)?.maxMark ?? 0;
        if (!inBounds(v, max)) {
          this.error.set('students.scores.fixCells');
          return;
        }
        entries.push({
          enrolmentId,
          componentId,
          mark: v.mark,
          isAbsent: v.isAbsent,
          isExempt: v.isExempt,
          masteryLevelId: null,
        });
      }
    }
    this.sent = { of: this.chosen(), edits: this.edits() };
    this.run(
      this.api.saveSheet({
        groupId: s.groupId,
        termId: s.termId,
        gradeSubjectId: s.scale.gradeSubjectId,
        period: s.period,
        entries,
      }),
      'students.scores.saved',
    );
  }

  protected act(action: ScoreSheetAction): void {
    const s = this.sheet();
    // The buttons do not know yet what was typed or pressed the moment before.
    if (!s || this.waits() || this.dirty()) return;
    this.run(
      this.api.sheetAction(
        {
          groupId: s.groupId,
          termId: s.termId,
          gradeSubjectId: s.scale.gradeSubjectId,
          period: s.period,
        },
        action,
      ),
      `students.scores.done.${action.toLowerCase()}`,
    );
  }

  private run(request: Observable<ScoreSheet>, message: string): void {
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(message);
        this.reading.reload();
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.sent = null;
        const sheet = this.sheet();
        if (sheet) this.settle(sheet);
        this.error.set(studentsErrorKey(e));
      },
    });
  }
}
