import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DefinitionApis, DefinitionSummary, LocalNamePipe, PageHeader } from '@shared';
import { MatrixSelection, SelectionMatrix } from '@shared/definitions-ui';
import { catchError, combineLatest, forkJoin, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { AcademicYearItem, OfferingKind, OfferingsMatrix } from '../data-access/models';

const KINDS: { kind: OfferingKind; type: string }[] = [
  { kind: 'Program', type: 'education.program' },
  { kind: 'Stage', type: 'education.stage' },
  { kind: 'Grade', type: 'education.grade' },
  { kind: 'Subject', type: 'education.subject' },
];

/**
 * Branch educational offerings (BR-EDU-008): which programs, stages, grades and subjects each branch offers,
 * for every year or one year. The branch view shows the active branch; the company view all visible branches.
 */
@Component({
  selector: 'app-offerings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    PageHeader,
    SelectionMatrix,
    LocalNamePipe,
    MatTabGroup,
    MatTab,
    MatButtonToggleGroup,
    MatButtonToggle,
    MatFormField,
    MatLabel,
    MatSelect,
    MatOption,
  ],
  template: `
    <app-page-header
      [title]="'education.offerings.title' | transloco"
      [subtitle]="'education.offerings.subtitle' | transloco"
    />
    <div class="toolbar">
      <mat-button-toggle-group
        [value]="view()"
        (change)="view.set($event.value)"
        [attr.aria-label]="'education.offerings.view' | transloco"
      >
        <mat-button-toggle value="branch" [disabled]="!activeBranch()">
          {{
            activeBranch()
              ? (activeBranch()! | localName)
              : ('education.branchCalendar.noBranch' | transloco)
          }}
        </mat-button-toggle>
        <mat-button-toggle value="company">{{
          'education.offerings.allBranches' | transloco
        }}</mat-button-toggle>
      </mat-button-toggle-group>
      <mat-form-field>
        <mat-label>{{ 'education.offerings.year' | transloco }}</mat-label>
        <mat-select [ngModel]="yearId()" (ngModelChange)="yearId.set($event)">
          <mat-option [value]="null">{{ 'education.offerings.allYears' | transloco }}</mat-option>
          @for (y of years(); track y.id) {
            <mat-option [value]="y.id">{{ y | localName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
    <mat-tab-group
      animationDuration="0ms"
      [selectedIndex]="kindIndex()"
      (selectedIndexChange)="kindIndex.set($event)"
    >
      @for (k of kinds; track k.kind) {
        <mat-tab [label]="'education.offerings.kinds.' + k.kind | transloco" />
      }
    </mat-tab-group>
    @if (data(); as d) {
      <app-selection-matrix
        [rows]="d.rows"
        [branches]="columns()"
        [cells]="d.matrix.cells"
        [saving]="saving()"
        [label]="'education.offerings.kinds.' + kinds[kindIndex()].kind | transloco"
        (save)="save($event)"
      />
    }
  `,
})
export class OfferingsPage {
  private readonly api = inject(EducationApi);
  private readonly apis = inject(DefinitionApis);
  private readonly branch = inject(BranchContextService);
  private readonly notifications = inject(NotificationService);
  private readonly matrix = viewChild(SelectionMatrix);

  protected readonly kinds = KINDS;
  protected readonly kindIndex = signal(0);
  protected readonly yearId = signal<string | null>(null);
  protected readonly view = signal<'branch' | 'company'>(
    this.branch.activeBranchId() ? 'branch' : 'company',
  );
  protected readonly saving = signal(false);
  private readonly reload = signal(0);
  protected readonly activeBranch = this.branch.activeBranch;

  protected readonly years = toSignal(
    this.api.years().pipe(catchError(() => of<AcademicYearItem[]>([]))),
    {
      initialValue: [] as AcademicYearItem[],
    },
  );

  protected readonly data = toSignal(
    combineLatest([
      toObservable(this.kindIndex),
      toObservable(this.yearId),
      toObservable(this.reload),
    ]).pipe(
      switchMap(([i, yearId]) =>
        forkJoin({
          matrix: this.api.offeringsMatrix(KINDS[i].kind, yearId),
          rows: this.apis.for(KINDS[i].type).lookup({ includeInactive: true, limit: 500 }),
        }).pipe(
          map(({ matrix, rows }) => ({ matrix, rows: visibleRows(rows, matrix) })),
          catchError(() => of(null)),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly columns = computed(() => {
    const d = this.data();
    if (!d) return [];
    const active = this.branch.activeBranchId();
    return this.view() === 'branch' && active
      ? d.matrix.branches.filter((b) => b.id === active)
      : d.matrix.branches;
  });

  protected save(changes: MatrixSelection[]): void {
    const kind = KINDS[this.kindIndex()].kind;
    this.saving.set(true);
    forkJoin(
      changes.map((c) =>
        this.api.setOffering(c.branchId, {
          kind,
          definitionId: c.definitionId,
          academicYearId: this.yearId(),
          status: c.status,
        }),
      ),
    ).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success('definitions.matrix.saved');
        this.matrix()?.reset();
        this.reload.update((n) => n + 1);
      },
      error: () => {
        this.saving.set(false);
        this.reload.update((n) => n + 1);
      },
    });
  }
}

function visibleRows(rows: DefinitionSummary[], matrix: OfferingsMatrix): DefinitionSummary[] {
  const selected = new Set(matrix.cells.map((c) => c.definitionId));
  return rows
    .filter((r) => r.isEffectivelyActive || selected.has(r.id))
    .sort((a, b) => a.sequence - b.sequence || a.code.localeCompare(b.code));
}
