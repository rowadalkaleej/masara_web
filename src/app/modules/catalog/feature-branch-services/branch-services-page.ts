import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DefinitionApis, DefinitionSummary, LocalNamePipe, PageHeader } from '@shared';
import { MatrixSelection, SelectionMatrix } from '@shared/definitions-ui';
import { catchError, combineLatest, forkJoin, map, of, switchMap } from 'rxjs';
import { CatalogApi, ServiceKind, ServiceMatrix } from '../data-access/catalog.api';
import { CATALOG_ABOVE } from '../ui/pages-above';

const KINDS: { kind: ServiceKind; type: string }[] = [
  { kind: 'AssessmentType', type: 'catalog.assessment_type' },
  { kind: 'PlanType', type: 'catalog.plan_type' },
  { kind: 'Service', type: 'catalog.service' },
  { kind: 'Specialization', type: 'catalog.specialization' },
  { kind: 'AssistiveToolCategory', type: 'catalog.assistive_tool_category' },
  { kind: 'AssistiveTool', type: 'catalog.assistive_tool' },
];

/**
 * Branch specialized services (FR-SEC-150…153): which assessments, plans, services, specializations and tools
 * each branch offers. The branch view shows the active branch; the all-branches view every branch the user may see.
 */
@Component({
  selector: 'app-branch-services-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    SelectionMatrix,
    LocalNamePipe,
    MatTabGroup,
    MatTab,
    MatButtonToggleGroup,
    MatButtonToggle,
  ],
  template: `
    <app-page-header
      [title]="'catalog.branchServices.title' | transloco"
      [subtitle]="'catalog.branchServices.subtitle' | transloco"
      [above]="above"
    />
    <div class="alert alert-info">{{ 'catalog.branchServices.note' | transloco }}</div>
    <div class="scope">
      <mat-button-toggle-group
        [value]="view()"
        (change)="view.set($event.value)"
        [attr.aria-label]="'catalog.branchServices.view' | transloco"
      >
        <mat-button-toggle value="branch" [disabled]="!activeBranch()">
          {{
            activeBranch()
              ? (activeBranch()! | localName)
              : ('catalog.branchServices.noBranch' | transloco)
          }}
        </mat-button-toggle>
        <mat-button-toggle value="all">{{
          'catalog.branchServices.allBranches' | transloco
        }}</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
    <mat-tab-group [selectedIndex]="kindIndex()" (selectedIndexChange)="kindIndex.set($event)">
      @for (k of kinds; track k.kind) {
        <mat-tab [label]="'catalog.branchServices.kinds.' + k.kind | transloco" />
      }
    </mat-tab-group>
    @if (data(); as d) {
      <app-selection-matrix
        [rows]="d.rows"
        [branches]="columns()"
        [cells]="d.matrix.cells"
        [saving]="saving()"
        [label]="'catalog.branchServices.kinds.' + kinds[kindIndex()].kind | transloco"
        (save)="save($event)"
      />
    }
  `,
  styles: `
    .scope {
      margin-block-end: 12px;
    }
  `,
})
export class BranchServicesPage {
  private readonly api = inject(CatalogApi);
  private readonly apis = inject(DefinitionApis);
  private readonly branch = inject(BranchContextService);
  private readonly notifications = inject(NotificationService);
  protected readonly above = [CATALOG_ABOVE];
  private readonly matrix = viewChild(SelectionMatrix);

  protected readonly kinds = KINDS;
  protected readonly kindIndex = signal(0);
  protected readonly view = signal<'branch' | 'all'>(
    this.branch.activeBranchId() ? 'branch' : 'all',
  );
  protected readonly saving = signal(false);
  private readonly reload = signal(0);
  protected readonly activeBranch = this.branch.activeBranch;

  protected readonly data = toSignal(
    combineLatest([toObservable(this.kindIndex), toObservable(this.reload)]).pipe(
      switchMap(([i]) =>
        forkJoin({
          matrix: this.api.servicesMatrix(KINDS[i].kind),
          rows: this.apis.for(KINDS[i].type).lookup({ includeInactive: true, limit: 500 }),
        }).pipe(
          map(({ matrix, rows }) => ({
            matrix,
            rows: visibleRows(rows, matrix),
          })),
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
        this.api.setService(c.branchId, { kind, definitionId: c.definitionId, status: c.status }),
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

/** Active definitions, plus inactive ones a branch still has selected. */
function visibleRows(rows: DefinitionSummary[], matrix: ServiceMatrix): DefinitionSummary[] {
  const selected = new Set(matrix.cells.map((c) => c.definitionId));
  return rows
    .filter((r) => r.isEffectivelyActive || selected.has(r.id))
    .sort((a, b) => a.sequence - b.sequence || a.code.localeCompare(b.code));
}
