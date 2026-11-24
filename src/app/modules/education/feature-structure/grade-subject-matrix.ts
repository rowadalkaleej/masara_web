import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { ApiError, AuthService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  DefinitionApis,
  DefinitionSummary,
  LocalNamePipe,
  PageHeader,
  inlineApiErrorKey,
} from '@shared';
import { DefinitionPicker } from '@shared/definitions-ui';
import { catchError, combineLatest, forkJoin, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { GradeSubjectItem, Requirement } from '../data-access/models';
import { P } from '../data-access/permissions';

type Cell = Requirement | 'none';
const NEXT: Record<Cell, Cell> = { none: 'Mandatory', Mandatory: 'Elective', Elective: 'none' };

/**
 * Grade subjects (BR-EDU-006, FR-EDU-060): grades grouped by stage × subjects, each cell Mandatory, Elective or
 * none. "Default" edits every program's base set; choosing a program edits that program's variant. Changes are
 * saved per grade after a summary confirm.
 */
@Component({
  selector: 'app-grade-subject-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoPipe, PageHeader, LocalNamePipe, DefinitionPicker, MatButton],
  template: `
    <app-page-header
      [title]="'education.gradeSubjects.title' | transloco"
      [subtitle]="'education.gradeSubjects.subtitle' | transloco"
    />
    <div class="toolbar">
      <div class="program">
        <label for="gsProgram">{{ 'education.gradeSubjects.program' | transloco }}</label>
        <app-definition-picker
          inputId="gsProgram"
          type="education.program"
          [ngModel]="programId()"
          (ngModelChange)="selectProgram($event)"
          [label]="'education.gradeSubjects.program' | transloco"
        />
      </div>
      <span class="muted">{{ 'education.gradeSubjects.programHint' | transloco }}</span>
    </div>
    @if (data(); as d) {
      <div class="scroll">
        <table
          class="matrix"
          role="grid"
          [attr.aria-label]="'education.gradeSubjects.title' | transloco"
        >
          <thead>
            <tr>
              <th class="sticky" scope="col">{{ 'education.fields.grade' | transloco }}</th>
              @for (s of d.subjects; track s.id) {
                <th scope="col">
                  <span dir="ltr" class="mono">{{ s.code }}</span>
                  <div class="sub">{{ s | localName }}</div>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (group of d.groups; track group.stage.id) {
              <tr class="stage">
                <th class="sticky" scope="rowgroup" [attr.colspan]="d.subjects.length + 1">
                  {{ group.stage | localName }}
                </th>
              </tr>
              @for (g of group.grades; track g.id; let r = $index) {
                <tr>
                  <th class="sticky" scope="row">{{ g | localName }}</th>
                  @for (s of d.subjects; track s.id; let c = $index) {
                    <td>
                      <button
                        type="button"
                        [class]="'cell c-' + cell(d.items, g.id, s.id)"
                        [class.changed]="changed(d.items, g.id, s.id)"
                        [disabled]="!canManage() || saving()"
                        [attr.data-cell]="g.code + ':' + s.code"
                        (click)="cycle(d.items, g.id, s.id)"
                        [attr.aria-label]="
                          (g | localName) +
                          ', ' +
                          (s | localName) +
                          ': ' +
                          ('education.gradeSubjects.' + cell(d.items, g.id, s.id) | transloco)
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
      @if (changes(d.items).length) {
        <div class="bar" role="status">
          <span>{{
            'education.gradeSubjects.pending' | transloco: { n: changes(d.items).length }
          }}</span>
          <button matButton type="button" (click)="discard()">
            {{ 'definitions.matrix.discard' | transloco }}
          </button>
          <button matButton="filled" type="button" [disabled]="saving()" (click)="save(d)">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      }
    }
  `,
  styles: `
    .toolbar {
      align-items: center;
    }
    .program {
      display: grid;
      gap: 4px;
      min-inline-size: 18rem;
      font-weight: 600;
      font-size: 13px;
    }
    .scroll {
      overflow-x: auto;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md, 8px);
      background: var(--color-surface);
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
    thead th {
      background: var(--color-surface-muted);
    }
    .sub {
      font-weight: 400;
      font-size: 11px;
      color: var(--color-text-muted);
    }
    .sticky {
      position: sticky;
      inset-inline-start: 0;
      background: var(--color-surface);
      text-align: start;
      min-inline-size: 12rem;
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
  protected readonly host = inject(ElementRef);

  protected readonly programId = signal<string | null>(null);
  protected readonly pending = signal(new Map<string, Cell>());
  protected readonly saving = signal(false);
  private readonly reload = signal(0);
  protected readonly canManage = computed(() => this.auth.hasPermission(P.structureManage));

  protected readonly data = toSignal(
    combineLatest([toObservable(this.programId), toObservable(this.reload)]).pipe(
      switchMap(([programId]) =>
        forkJoin({
          stages: this.apis.for('education.stage').lookup({ limit: 100 }),
          grades: this.apis.for('education.grade').lookup({ limit: 200 }),
          subjects: this.apis.for('education.subject').lookup({ limit: 200 }),
          items: this.api.gradeSubjects(programId),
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
            items: items.filter((i) => i.isActive && i.programId === programId),
          })),
          catchError(() => of(null)),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected selectProgram(id: string | null): void {
    this.programId.set(id);
    this.discard();
  }

  protected discard(): void {
    this.pending.set(new Map());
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

  protected cycle(items: GradeSubjectItem[], gradeId: string, subjectId: string): void {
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
    const grades = [...new Set(this.changes(d.items).map((k) => k.split('|')[0]))];
    const ok = await this.confirm.ask({
      titleKey: 'education.gradeSubjects.confirmTitle',
      messageKey: 'education.gradeSubjects.confirmMessage',
      params: { n: this.changes(d.items).length, grades: grades.length },
    });
    if (!ok) return;
    this.saving.set(true);
    forkJoin(
      grades.map((gradeId) =>
        this.api.setGradeSubjects(
          gradeId,
          this.programId(),
          d.subjects.map((s) => {
            const c = this.cell(d.items, gradeId, s.id);
            return { subjectId: s.id, requirement: c === 'none' ? null : c };
          }),
        ),
      ),
    ).subscribe({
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
