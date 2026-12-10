import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiError, BranchContextService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, PageHeader } from '@shared';
import { Observable, catchError, combineLatest, map, of, switchMap } from 'rxjs';
import {
  GroupOption,
  MasteryLevelItem,
  ScoreEntry,
  ScoreSheet,
  ScoreStatus,
  ScoreSheetAction,
  ScoreSheetSubject,
  SheetComponent,
  TermOption,
  YearOption,
} from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { termsOf } from '../ui/enrolment-dialogs';
import { CellValue, formatCell, inBounds, nextCell, parseCell } from '../ui/score-grid';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe, studentsErrorKey } from '../ui/student-ui';

const MAX_PERIODS = 4;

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
        <mat-form-field>
          <mat-select
            [(ngModel)]="yearIdValue"
            (ngModelChange)="yearId.set($event)"
            [aria-label]="'students.fields.year' | transloco"
            [placeholder]="'students.fields.year' | transloco"
          >
            @for (y of years(); track y.id) {
              <mat-option [value]="y.id">{{ y | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.scores.term' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="termId()"
            (ngModelChange)="termId.set($event)"
            [aria-label]="'students.scores.term' | transloco"
            [placeholder]="'students.scores.term' | transloco"
          >
            @for (t of terms(); track t.id) {
              <mat-option [value]="t.id">{{ t | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.group' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="groupId()"
            (ngModelChange)="groupId.set($event)"
            [aria-label]="'students.fields.group' | transloco"
            [placeholder]="'students.fields.group' | transloco"
          >
            @for (g of groups(); track g.id) {
              <mat-option [value]="g.id">{{ g | localName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.results.subject' | transloco
        }}</span>
        <mat-form-field class="grow">
          <mat-select
            [ngModel]="subjectId()"
            (ngModelChange)="subjectId.set($event)"
            [aria-label]="'students.results.subject' | transloco"
            [placeholder]="'students.results.subject' | transloco"
          >
            @for (s of subjects(); track s.scale.gradeSubjectId) {
              <mat-option [value]="s.scale.gradeSubjectId">
                {{ s.scale.subjectNameAr }} / {{ s.scale.subjectNameEn }}
                @if (!s.canEnter) {
                  ({{ 'students.scores.readOnly' | transloco }})
                }
              </mat-option>
            }
          </mat-select>
        </mat-form-field>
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
            <h2 class="card-title">{{ s.scale.subjectNameAr }} · {{ s.scale.subjectNameEn }}</h2>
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
        <div class="table-wrap">
          <table class="grid" #grid>
            <thead>
              <tr>
                <th scope="col">{{ 'students.fields.studentNumber' | transloco }}</th>
                <th scope="col">{{ 'students.fields.name' | transloco }}</th>
                @if (isLevels()) {
                  <th scope="col">{{ 'students.scores.level' | transloco }}</th>
                } @else {
                  @for (c of s.components; track c.id) {
                    <th scope="col">
                      {{ c | localName }} <span class="muted">/{{ c.maxMark }}</span>
                    </th>
                  }
                }
              </tr>
            </thead>
            <tbody>
              @for (r of s.rows; track r.enrolmentId; let ri = $index) {
                <tr>
                  <td dir="ltr" class="mono">{{ r.studentNumber }}</td>
                  <th scope="row">{{ r | studentName }}</th>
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
                            <mat-option [value]="l.id">{{ l | localName }}</mat-option>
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
              [disabled]="busy() || !dirty()"
            >
              <mat-icon svgIcon="save" /> {{ 'common.save' | transloco }}
            </button>
            <button
              matButton="outlined"
              type="button"
              (click)="act('Submit')"
              [disabled]="busy() || dirty()"
            >
              <mat-icon svgIcon="send" /> {{ 'students.scores.submit' | transloco }}
            </button>
          }
          @if (s.canApprove) {
            <button
              matButton="outlined"
              type="button"
              (click)="act('Approve')"
              [disabled]="busy() || dirty()"
            >
              <mat-icon svgIcon="verified" /> {{ 'students.scores.approve' | transloco }}
            </button>
            <button
              matButton="filled"
              type="button"
              (click)="act('Publish')"
              [disabled]="busy() || dirty()"
            >
              <mat-icon svgIcon="campaign" /> {{ 'students.scores.publish' | transloco }}
            </button>
          }
        </div>
      </section>
    } @else if (subjectId()) {
      <p class="muted">{{ 'common.loading' | transloco }}</p>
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
    .table-wrap {
      overflow-x: auto;
    }
    .grid {
      border-collapse: collapse;
      inline-size: 100%;
    }
    .grid th,
    .grid td {
      border: 1px solid var(--color-border-strong);
      padding: 4px 6px;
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
  private readonly notifications = inject(NotificationService);
  private readonly gridRef = viewChild<ElementRef<HTMLTableElement>>('grid');

  protected readonly branch = this.context.activeBranch;
  protected readonly periods = Array.from({ length: MAX_PERIODS }, (_, i) => i + 1);
  protected yearIdValue = '';
  protected readonly yearId = signal('');
  protected readonly termId = signal('');
  protected readonly groupId = signal('');
  protected readonly subjectId = signal('');
  protected readonly period = signal(1);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly reload = signal(0);
  /** Edits not yet saved: enrolment → component (or "level") → value. */
  private readonly edits = signal(new Map<string, CellValue | string | null>());
  protected readonly dirty = computed(() => this.edits().size > 0);

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as YearOption[]))),
    {
      initialValue: [] as YearOption[],
    },
  );
  protected readonly terms = toSignal(termsOf(this.api, toObservable(this.yearId)), {
    initialValue: [] as TermOption[],
  });
  protected readonly groups = toSignal(
    combineLatest([toObservable(this.context.activeBranchId), toObservable(this.yearId)]).pipe(
      switchMap(([branchId, yearId]) =>
        branchId && yearId
          ? this.api.groups(branchId, yearId).pipe(
              map((p) => p.items),
              catchError(() => of([] as GroupOption[])),
            )
          : of([] as GroupOption[]),
      ),
    ),
    { initialValue: [] as GroupOption[] },
  );
  protected readonly subjects = toSignal(
    combineLatest([toObservable(this.groupId), toObservable(this.termId)]).pipe(
      switchMap(([groupId, termId]) =>
        groupId && termId
          ? this.api
              .sheetSubjects(groupId, termId)
              .pipe(catchError(() => of([] as ScoreSheetSubject[])))
          : of([] as ScoreSheetSubject[]),
      ),
    ),
    { initialValue: [] as ScoreSheetSubject[] },
  );
  protected readonly levels = toSignal(
    this.api.masteryLevels().pipe(catchError(() => of([] as MasteryLevelItem[]))),
    { initialValue: [] as MasteryLevelItem[] },
  );
  protected readonly isLevels = computed(
    () =>
      this.subjects().find((s) => s.scale.gradeSubjectId === this.subjectId())?.scale.layout ===
      'MasteryLevels',
  );

  private readonly query = computed(() => ({
    groupId: this.groupId(),
    termId: this.termId(),
    gradeSubjectId: this.subjectId(),
    period: this.isLevels() ? this.period() : null,
    reload: this.reload(),
  }));

  protected readonly sheet = toSignal(
    toObservable(this.query).pipe(
      switchMap((q) => {
        this.edits.set(new Map());
        if (!q.groupId || !q.termId || !q.gradeSubjectId) return of(null);
        return this.api
          .sheet({
            groupId: q.groupId,
            termId: q.termId,
            gradeSubjectId: q.gradeSubjectId,
            period: q.period,
          })
          .pipe(
            catchError((e: ApiError) => {
              this.error.set(studentsErrorKey(e));
              return of(null);
            }),
          );
      }),
    ),
    { initialValue: null },
  );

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
      const active = this.years().find((y) => y.status === 'Active') ?? this.years()[0];
      if (active && !this.yearId()) {
        this.yearId.set(active.id);
        this.yearIdValue = active.id;
      }
    });
    effect(() => {
      const t = this.terms().find((x) => x.status === 'Active') ?? this.terms()[0];
      if (t && !this.terms().some((x) => x.id === this.termId())) this.termId.set(t.id);
    });
    effect(() => {
      const subjects = this.subjects();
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

  private saved(enrolmentId: string, componentId: string): CellValue {
    const cell = this.sheet()
      ?.rows.find((r) => r.enrolmentId === enrolmentId)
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
    const next = new Map(this.edits());
    next.set(this.key(enrolmentId, componentId), value === 'invalid' ? text : value);
    this.edits.set(next);
  }

  protected levelOf(enrolmentId: string): string | null {
    const edit = this.edits().get(this.key(enrolmentId, 'level'));
    if (edit !== undefined) return edit as string | null;
    return (
      this.sheet()?.rows.find((r) => r.enrolmentId === enrolmentId)?.level?.masteryLevelId ?? null
    );
  }

  protected setLevel(enrolmentId: string, id: string | null): void {
    const next = new Map(this.edits());
    next.set(this.key(enrolmentId, 'level'), id);
    this.edits.set(next);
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
    if (!s) return;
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
    if (!s) return;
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
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(studentsErrorKey(e));
      },
    });
  }
}
