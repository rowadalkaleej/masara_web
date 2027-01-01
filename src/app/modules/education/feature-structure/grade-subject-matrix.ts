import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { ApiError, AuthService, LanguageService, NotificationService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  DefinitionApis,
  DefinitionSummary,
  ListSelect,
  Loaded,
  LocalNamePipe,
  PageHeader,
  focusAfterRemoval,
  inlineApiErrorKey,
  localName,
  WaitsDirective,
  TextLangDirective,
  Sentence,
  joinNames,
  unmarked,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { forkJoin, map } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectItem, GradeSubjectTermItem, Requirement } from '../data-access/models';
import { P } from '../data-access/permissions';
import { EDUCATION_ABOVE } from '../ui/pages-above';

type Cell = Requirement | 'none';
const NEXT: Record<Cell, Cell> = { none: 'Mandatory', Mandatory: 'Elective', Elective: 'none' };

type Mode = 'grade' | 'subject';

/**
 * Grade subjects (BR-EDU-006, FR-EDU-060): grades grouped by stage × subjects, each cell Mandatory, Elective or
 * none, as it stands in the chosen term (plans/grade-subject-terms). A save applies from that term onwards; earlier
 * terms keep what they had. "Default" edits every program's base set; choosing a program edits that program's
 * variant. "By subject" shows one subject's grades and saves that subject. Changes are saved after a summary confirm.
 */
@Component({
  selector: 'app-grade-subject-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    PageHeader,
    LocalNamePipe,
    DefinitionPicker,
    MatButton,
    MatButtonToggleGroup,
    MatButtonToggle,
    ListSelect,
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <app-page-header
      [title]="'education.gradeSubjects.title' | transloco"
      [subtitle]="'education.gradeSubjects.subtitle' | transloco"
      [above]="above"
    />
    <div class="toolbar">
      <mat-button-toggle-group
        [value]="mode()"
        (change)="selectMode($event.value)"
        [attr.aria-label]="'education.gradeSubjects.view' | transloco"
      >
        <mat-button-toggle value="grade">{{
          'education.gradeSubjects.byGrade' | transloco
        }}</mat-button-toggle>
        <mat-button-toggle value="subject">{{
          'education.gradeSubjects.bySubject' | transloco
        }}</mat-button-toggle>
      </mat-button-toggle-group>
      <div class="filter">
        <span class="filter-label" id="gs-term-label">{{
          'education.gradeSubjects.term' | transloco
        }}</span>
        <app-list-select
          inputId="gs-term"
          [ngModel]="termId()"
          (ngModelChange)="selectTerm($event)"
          [list]="terms"
          [textOf]="termText"
          emptyKey="education.gradeSubjects.noTerms"
        />
      </div>
      @if (mode() === 'subject') {
        <div class="filter">
          <span class="filter-label" id="gs-subject-label">{{
            'education.gradeSubjects.subject' | transloco
          }}</span>
          <app-list-select
            inputId="gs-subject"
            [ngModel]="subjectId()"
            (ngModelChange)="selectSubject($event)"
            [list]="subjects"
            [textOf]="subjectText"
          />
        </div>
      }
      <div class="filter program">
        <label class="filter-label" for="gsProgram">{{
          'education.gradeSubjects.program' | transloco
        }}</label>
        <app-definition-picker
          inputId="gsProgram"
          type="education.program"
          [ngModel]="programId()"
          (ngModelChange)="selectProgram($event)"
          [label]="'education.gradeSubjects.program' | transloco"
          [placeholder]="'education.gradeSubjects.everyProgram' | transloco"
        />
      </div>
    </div>
    <p class="muted hint">
      {{ 'education.gradeSubjects.programHint' | transloco }}
      @if (term(); as t) {
        &ngsp;<app-sentence
          key="education.gradeSubjects.termHint"
          [params]="{ term: termName(t) }"
        />
      }
    </p>
    @if (data(); as d) {
      <div class="grid-frame">
        <table
          data-after-removal="add"
          class="matrix grid-table"
          role="grid"
          [attr.aria-label]="'education.gradeSubjects.title' | transloco"
        >
          <thead>
            <tr>
              <th class="sticky" scope="col">{{ 'education.fields.grade' | transloco }}</th>
              @for (s of shown(d.subjects); track s.id) {
                <th scope="col">
                  <span dir="ltr" class="mono">{{ s.code }}</span>
                  <div class="sub">
                    <bdi>{{ s | localName }}</bdi>
                  </div>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (group of d.groups; track group.stage.id) {
              <tr class="stage">
                <th class="sticky" scope="rowgroup" [attr.colspan]="shown(d.subjects).length + 1">
                  <bdi>{{ group.stage | localName }}</bdi>
                </th>
              </tr>
              @for (g of group.grades; track g.id; let r = $index) {
                <tr>
                  <th class="sticky" scope="row">
                    <bdi>{{ g | localName }}</bdi>
                  </th>
                  @for (s of shown(d.subjects); track s.id; let c = $index) {
                    <td>
                      <button
                        type="button"
                        [class]="'cell c-' + cell(d.items, g.id, s.id)"
                        [class.changed]="changed(d.items, g.id, s.id)"
                        [class.timed]="history(d.all, g.id, s.id) !== ''"
                        [title]="history(d.all, g.id, s.id)"
                        [disabled]="!canManage()"
                        [attr.aria-disabled]="saving() || null"
                        [attr.data-cell]="g.code + ':' + s.code"
                        (click)="cycle(d.items, g.id, s.id)"
                        [attr.aria-label]="
                          (g | localName) +
                          ', ' +
                          (s | localName) +
                          ': ' +
                          ('education.gradeSubjects.' + cell(d.items, g.id, s.id) | transloco) +
                          (history(d.all, g.id, s.id) ? '. ' + history(d.all, g.id, s.id) : '')
                        "
                      >
                        {{
                          'education.gradeSubjects.short.' + cell(d.items, g.id, s.id) | transloco
                        }}
                      </button>
                    </td>
                  }
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      <p class="legend muted">{{ 'education.gradeSubjects.legend' | transloco }}</p>
      @if (mode() === 'subject') {
        <section class="scales" aria-labelledby="gs-scales-title">
          <h2 id="gs-scales-title">{{ 'education.scale.listTitle' | transloco }}</h2>
          <ul>
            @for (link of scaleLinks(d); track link.id) {
              <li>
                <a [routerLink]="[link.id, 'scale']"
                  ><bdi>{{ link.grade | localName }}</bdi></a
                >
              </li>
            } @empty {
              <li class="muted">{{ 'education.scale.none' | transloco }}</li>
            }
          </ul>
        </section>
      }
      @if (changes(d.items).length) {
        <div class="bar in-reach" role="status">
          <span>{{
            'education.gradeSubjects.pending' | transloco: { n: changes(d.items).length }
          }}</span>
          <button matButton type="button" data-removes [appWaits]="saving()" (click)="discard()">
            {{ 'definitions.matrix.discard' | transloco }}
          </button>
          <button
            matButton="filled"
            type="button"
            data-removes
            [appWaits]="saving()"
            (click)="save(d)"
          >
            {{ 'common.save' | transloco }}
          </button>
        </div>
      }
    }
  `,
  styles: `
    .scales h2 {
      margin: 16px 0 8px;
      font-size: 15px;
    }
    .scales ul {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      padding: 0;
      margin: 0;
      list-style: none;
    }
    .toolbar {
      align-items: flex-end;
      flex-wrap: wrap;
    }
    .filter {
      min-inline-size: min(20rem, 100%);
    }
    .program {
      min-inline-size: min(18rem, 100%);
    }
    .hint {
      margin-block: 8px 12px;
    }
    .timed {
      background-image: radial-gradient(
        circle at 85% 20%,
        var(--color-gold) 0 3px,
        transparent 3.5px
      );
    }
    .matrix {
      border-collapse: separate;
      border-spacing: 0;
      min-inline-size: 100%;
    }
    th,
    td {
      padding: 6px 8px;
      border-block-end: 1px solid var(--color-border);
      text-align: center;
      font-size: 13px;
    }
    .sub {
      font-weight: 400;
      font-size: 12px;
    }
    .sticky {
      position: sticky;
      inset-inline-start: 0;
      background: var(--color-surface);
      text-align: start;
      min-inline-size: 12rem;
    }
    thead .sticky {
      background: var(--color-primary);
    }
    .stage th {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font-weight: 700;
    }
    .cell {
      min-inline-size: 2.25rem;
      block-size: 26px;
      border-radius: 6px;
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      cursor: pointer;
      font-weight: 700;
    }
    .c-Mandatory {
      background: var(--color-primary);
      color: #fff;
    }
    .c-Elective {
      background: var(--color-warning-soft);
      color: var(--color-warning);
    }
    .changed {
      outline: 2px solid var(--color-gold);
    }
    .bar {
      position: sticky;
      inset-block-end: 0;
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: flex-end;
      padding: 10px 12px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md, 8px);
    }
    .bar span {
      margin-inline-end: auto;
    }
  `,
})
export class GradeSubjectMatrix {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly host = inject(ElementRef);
  protected readonly above = [EDUCATION_ABOVE];

  protected readonly mode = signal<Mode>('grade');
  protected readonly programId = signal<string | null>(null);
  protected readonly subjectId = signal<string | null>(null);
  private readonly chosenTermId = signal<string | null>(null);
  protected readonly pending = signal(new Map<string, Cell>());
  protected readonly saving = signal(false);
  private readonly reload = signal(0);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.structureManage));

  protected readonly terms = Loaded.now(() => this.api.gradeSubjectTerms());
  /** The chosen term, else the current one; null while the calendar has no terms. */
  protected readonly termId = computed(
    () => this.chosenTermId() ?? this.terms.value()?.find((t) => t.isCurrent)?.id ?? null,
  );
  protected readonly term = computed(
    () => this.terms.value()?.find((t) => t.id === this.termId()) ?? null,
  );

  private readonly matrix = new Loaded(() => {
    const programId = this.programId();
    return forkJoin({
      stages: this.apis.for('education.stage').lookup({ limit: 100 }),
      grades: this.apis.for('education.grade').lookup({ limit: 200 }),
      subjects: this.apis.for('education.subject').lookup({ limit: 200 }),
      items: this.api.gradeSubjects(programId, this.termId()),
    }).pipe(
      map(({ stages, grades, subjects, items }) => ({
        subjects: [...subjects].sort((a, b) => a.code.localeCompare(b.code)),
        groups: [...stages]
          .sort((a, b) => a.sequence - b.sequence)
          .map((stage) => ({
            stage,
            grades: grades
              .filter((g) => g.parentId === stage.id)
              .sort((a, b) => a.sequence - b.sequence),
          }))
          .filter((g) => g.grades.length),
        all: items.filter((i) => i.programId === programId),
        items: items.filter((i) => i.isActive && i.programId === programId),
      })),
    );
  });
  protected readonly data = this.matrix.value;
  protected readonly subjects = this.matrix.map((d) => d.subjects);
  protected readonly termText = (t: GradeSubjectTermItem) => this.termName(t);
  protected readonly subjectText = (s: DefinitionSummary) =>
    joinNames([s.code, localName(this.language.code(), s.nameAr, s.nameEn)], ' · ');

  constructor() {
    focusAfterRemoval(this.pending);
    // What is shown stays until the new answer is there.
    effect(() => {
      this.programId();
      this.termId();
      this.reload();
      untracked(() => this.matrix.reload());
    });
  }

  protected termName(t: GradeSubjectTermItem): string {
    const ar = this.language.code() === 'ar';
    return joinNames(ar ? [t.nameAr, t.yearNameAr] : [t.nameEn, t.yearNameEn], ' · ');
  }

  /** "By subject": the grades that teach the chosen subject now, each with a link to its scale (S15). */
  protected scaleLinks(d: {
    subjects: DefinitionSummary[];
    groups: { grades: DefinitionSummary[] }[];
    items: GradeSubjectItem[];
  }): { id: string; grade: DefinitionSummary }[] {
    const subjectId = this.subjectId() ?? d.subjects[0]?.id;
    return d.groups
      .flatMap((g) => g.grades)
      .map((grade) => ({
        grade,
        item: d.items.find((i) => i.gradeId === grade.id && i.subjectId === subjectId),
      }))
      .filter((x) => !!x.item)
      .map((x) => ({ id: x.item!.id, grade: x.grade }));
  }

  /** The subjects shown as columns: all of them, or the chosen one in "by subject" mode. */
  protected shown(subjects: DefinitionSummary[]): DefinitionSummary[] {
    if (this.mode() === 'grade') return subjects;
    const id = this.subjectId() ?? subjects[0]?.id;
    return subjects.filter((s) => s.id === id);
  }

  protected async selectMode(mode: Mode): Promise<void> {
    if (!(await this.leave())) return;
    this.mode.set(mode);
  }

  protected async selectProgram(id: string | null): Promise<void> {
    if (!(await this.leave())) return;
    this.programId.set(id);
  }

  protected async selectTerm(id: string): Promise<void> {
    if (!(await this.leave())) return;
    this.chosenTermId.set(id);
  }

  protected async selectSubject(id: string): Promise<void> {
    if (!(await this.leave())) return;
    this.subjectId.set(id);
  }

  /** Switching what is shown drops unsaved cells, after asking. */
  private async leave(): Promise<boolean> {
    const d = this.data();
    if (d && this.changes(d.items).length) {
      const ok = await this.confirm.ask({
        titleKey: 'education.gradeSubjects.discardTitle',
        messageKey: 'education.gradeSubjects.discardMessage',
      });
      if (!ok) return false;
    }
    this.discard();
    return true;
  }

  protected discard(): void {
    this.pending.set(new Map());
  }

  /** "From Term 1 · 2026/2027 until Term 2 · 2026/2027" for links whose subject starts or ends in a term. */
  protected history(all: GradeSubjectItem[], gradeId: string, subjectId: string): string {
    const item = all.find((i) => i.gradeId === gradeId && i.subjectId === subjectId);
    if (!item || item.periods.every((p) => !p.startTermId && !p.endTermId)) return '';
    const name = (id: string | null) => {
      const t = id ? this.terms.value()?.find((x) => x.id === id) : null;
      return t ? unmarked(this.termName(t)) : '';
    };
    return item.periods
      .map((p) =>
        this.transloco.translate(
          p.endTermId
            ? p.startTermId
              ? 'education.gradeSubjects.periodBetween'
              : 'education.gradeSubjects.periodUntil'
            : 'education.gradeSubjects.periodFrom',
          {
            from: name(p.startTermId),
            until: name(p.endTermId),
            requirement: this.transloco.translate('education.gradeSubjects.' + p.requirement),
          },
        ),
      )
      .join('; ');
  }

  private savedCell(items: GradeSubjectItem[], gradeId: string, subjectId: string): Cell {
    return (
      items.find((i) => i.gradeId === gradeId && i.subjectId === subjectId)?.requirement ?? 'none'
    );
  }

  protected cell(items: GradeSubjectItem[], gradeId: string, subjectId: string): Cell {
    return (
      this.pending().get(`${gradeId}|${subjectId}`) ?? this.savedCell(items, gradeId, subjectId)
    );
  }

  protected changed(items: GradeSubjectItem[], gradeId: string, subjectId: string): boolean {
    const p = this.pending().get(`${gradeId}|${subjectId}`);
    return p !== undefined && p !== this.savedCell(items, gradeId, subjectId);
  }

  /** Waits like `[appWaits]`, which brings a tooltip for each of hundreds of cells. */
  protected cycle(items: GradeSubjectItem[], gradeId: string, subjectId: string): void {
    if (this.saving()) return;
    const next = NEXT[this.cell(items, gradeId, subjectId)];
    this.pending.update((m) => new Map(m).set(`${gradeId}|${subjectId}`, next));
  }

  protected changes(items: GradeSubjectItem[]): string[] {
    return [...this.pending().keys()].filter((k) => {
      const [g, s] = k.split('|');
      return this.changed(items, g, s);
    });
  }

  protected async save(d: {
    subjects: DefinitionSummary[];
    items: GradeSubjectItem[];
  }): Promise<void> {
    const changes = this.changes(d.items).map((k) => k.split('|'));
    const term = this.term();
    const ok = await this.confirm.ask({
      titleKey: 'education.gradeSubjects.confirmTitle',
      messageKey: term
        ? 'education.gradeSubjects.confirmMessageTerm'
        : 'education.gradeSubjects.confirmMessage',
      params: {
        n: changes.length,
        grades: new Set(changes.map(([g]) => g)).size,
        term: term ? this.termName(term) : '',
      },
    });
    if (!ok) return;
    this.saving.set(true);
    const programId = this.programId();
    const termId = this.termId();
    // Only changed cells are sent, so other subjects' plans for later terms stay as they are.
    const requirement = (c: Cell) => (c === 'none' ? null : c);
    const calls =
      this.mode() === 'subject'
        ? [...new Set(changes.map(([, s]) => s))].map((subjectId) =>
            this.api.setSubjectGrades(
              subjectId,
              programId,
              termId,
              changes
                .filter(([, s]) => s === subjectId)
                .map(([gradeId]) => ({
                  gradeId,
                  requirement: requirement(this.cell(d.items, gradeId, subjectId)),
                })),
            ),
          )
        : [...new Set(changes.map(([g]) => g))].map((gradeId) =>
            this.api.setGradeSubjects(
              gradeId,
              programId,
              termId,
              changes
                .filter(([g]) => g === gradeId)
                .map(([, subjectId]) => ({
                  subjectId,
                  requirement: requirement(this.cell(d.items, gradeId, subjectId)),
                })),
            ),
          );
    forkJoin(calls).subscribe({
      next: () => {
        this.saving.set(false);
        this.pending.set(new Map());
        this.notifications.success('education.gradeSubjects.saved');
        this.reload.update((n) => n + 1);
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        const key = inlineApiErrorKey(e);
        if (key) this.notifications.error(key);
      },
    });
  }
}
