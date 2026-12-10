import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { ApiError, AuthService, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, PageHeader } from '@shared';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { GroupOption, YearOption, YearResults } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { StatusTag } from '../ui/status-tag';
import { StudentNamePipe, studentsErrorKey } from '../ui/student-ui';
import { YearResultDialog, YearResultDialogData } from '../ui/year-result-dialog';

interface Row {
  student: { id: string; fullNameAr: string; fullNameEn: string | null };
  year: YearResults | null;
}

/**
 * Results approval (S16) for a group and year: each student's calculated average, general grade and outcome, with
 * the year result's state. Open one to set conduct and outcome, approve it, then publish it to the parents. Term
 * marks are approved and published on the score entry sheet.
 */
@Component({
  selector: 'app-results-approval',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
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
      [title]="'students.approval.title' | transloco"
      [subtitle]="branch() ? (branch()! | localName) : ('students.noBranch' | transloco)"
    />
    <div class="toolbar">
      <div class="filter">
        <span class="filter-label" aria-hidden="true">{{
          'students.fields.year' | transloco
        }}</span>
        <mat-form-field>
          <mat-select
            [ngModel]="yearId()"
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
      <a matButton routerLink="/students/scores"
        ><mat-icon svgIcon="edit_note" /> {{ 'students.scores.title' | transloco }}</a
      >
    </div>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <section class="card">
      <table class="simple">
        <thead>
          <tr>
            <th scope="col">{{ 'students.fields.name' | transloco }}</th>
            <th scope="col" class="num">{{ 'students.results.average' | transloco }}</th>
            <th scope="col">{{ 'students.results.generalGrade' | transloco }}</th>
            <th scope="col">{{ 'students.results.outcome' | transloco }}</th>
            <th scope="col">{{ 'students.fields.status' | transloco }}</th>
            <th scope="col">
              <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.student.id) {
            <tr>
              <th scope="row">
                <a [routerLink]="['/students', r.student.id]">{{ r.student | studentName }}</a>
              </th>
              <td class="num">{{ num(r.year?.result?.average ?? r.year?.calculated?.average) }}</td>
              <td>
                @if (r.year?.result?.generalGrade ?? r.year?.calculated?.generalGrade; as g) {
                  {{ g | localName }}
                } @else {
                  —
                }
              </td>
              <td>
                {{
                  r.year?.result?.result
                    ? ('students.outcomes.' + r.year!.result!.result | transloco)
                    : '—'
                }}
              </td>
              <td>
                @if (r.year?.result; as y) {
                  <app-status-tag [status]="y.publishedAt ? 'Published' : y.status" />
                } @else if (r.year && !r.year.calculated.complete) {
                  <span class="muted">{{ 'students.results.incompleteShort' | transloco }}</span>
                } @else {
                  —
                }
              </td>
              <td>
                @if (r.year; as y) {
                  <button matButton type="button" (click)="open(y)">
                    {{ 'students.approval.open' | transloco }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="muted">
                {{
                  (groupId() ? 'students.scores.noStudents' : 'students.approval.pick') | transloco
                }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
  styles: `
    .simple {
      inline-size: 100%;
      border-collapse: collapse;
    }
    .simple th,
    .simple td {
      text-align: start;
      padding: 6px 8px;
      border-block-end: 1px solid var(--color-border-strong);
      white-space: nowrap;
    }
    .simple .num {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ResultsApproval {
  private readonly api = inject(StudentsApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);
  private readonly dialog = inject(MatDialog);
  protected readonly branch = this.context.activeBranch;
  protected readonly yearId = signal('');
  protected readonly groupId = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly reload = signal(0);

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of([] as YearOption[]))),
    {
      initialValue: [] as YearOption[],
    },
  );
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
  protected readonly rows = toSignal(
    combineLatest([
      toObservable(this.context.activeBranchId),
      toObservable(this.yearId),
      toObservable(this.groupId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([branchId, yearId, groupId]) => {
        if (!branchId || !yearId || !groupId) return of([] as Row[]);
        // One request for the whole group (review fix: one per student before, and at most 100 students).
        return this.api.groupResults(groupId).pipe(
          map((list) =>
            list.map((r): Row => ({
              student: { id: r.studentId, fullNameAr: r.fullNameAr, fullNameEn: r.fullNameEn },
              year: r.year,
            })),
          ),
          catchError((e: ApiError) => {
            this.error.set(studentsErrorKey(e));
            return of([] as Row[]);
          }),
        );
      }),
    ),
    { initialValue: [] as Row[] },
  );

  constructor() {
    effect(() => {
      const active = this.years().find((y) => y.status === 'Active') ?? this.years()[0];
      if (active && !this.yearId()) this.yearId.set(active.id);
    });
  }

  protected num(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : String(Math.round(v * 100) / 100);
  }

  protected open(year: YearResults): void {
    this.dialog
      .open<YearResultDialog, YearResultDialogData>(YearResultDialog, {
        width: '44rem',
        maxWidth: 'calc(100vw - 32px)',
        data: { year, canApprove: this.auth.hasPermission(SP.resultsApprove) },
      })
      .afterClosed()
      .subscribe(() => this.reload.update((n) => n + 1));
  }
}
