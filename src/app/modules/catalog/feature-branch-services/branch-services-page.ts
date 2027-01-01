import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { BranchContextService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  DefinitionApis,
  DefinitionSummary,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Skeleton,
  UNSAVED,
  TextLangDirective,
} from '@shared';
import { MatrixSelection, SelectionMatrix } from '@shared/definitions-ui';
import { forkJoin, map } from 'rxjs';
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
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  imports: [
    TranslocoPipe,
    PageHeader,
    SelectionMatrix,
    LocalNamePipe,
    LoadFailed,
    Skeleton,
    MatTabGroup,
    MatTab,
    MatButtonToggleGroup,
    MatButtonToggle,
    TextLangDirective,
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
          <bdi>{{
            activeBranch()
              ? (activeBranch()! | localName)
              : ('catalog.branchServices.noBranch' | transloco)
          }}</bdi>
        </mat-button-toggle>
        <mat-button-toggle value="all">{{
          'catalog.branchServices.allBranches' | transloco
        }}</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
    <mat-tab-group [selectedIndex]="tabIndex()" (selectedIndexChange)="choose($event)">
      @for (k of kinds; track k.kind) {
        <mat-tab [label]="'catalog.branchServices.kinds.' + k.kind | transloco" />
      }
    </mat-tab-group>
    @if (data.value(); as d) {
      <app-selection-matrix
        [rows]="d.rows"
        [branches]="columns()"
        [cells]="d.matrix.cells"
        [saving]="saving()"
        [label]="'catalog.branchServices.kinds.' + kinds[kindIndex()].kind | transloco"
        (save)="save($event)"
      />
    } @else if (data.failed()) {
      <app-load-failed (retry)="data.reload()" />
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .scope {
      margin-block-end: 12px;
    }
  `,
})
export class BranchServicesPage implements HasUnsavedChanges {
  private readonly api = inject(CatalogApi);
  private readonly apis = inject(DefinitionApis);
  private readonly branch = inject(BranchContextService);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);
  protected readonly above = [CATALOG_ABOVE];
  private readonly matrix = viewChild(SelectionMatrix);

  protected readonly kinds = KINDS;
  protected readonly kindIndex = signal(0);
  /** The tab that was pressed. The matrix is still that of `kindIndex` until the question about its marks is answered. */
  protected readonly tabIndex = signal(0);
  protected readonly view = signal<'branch' | 'all'>(
    this.branch.activeBranchId() ? 'branch' : 'all',
  );
  protected readonly saving = signal(false);
  protected readonly activeBranch = this.branch.activeBranch;

  /** The entries of a kind with what each branch offers. Read again after a save, which keeps the matrix until then. */
  protected readonly data = Loaded.following(() => {
    const { kind, type } = KINDS[this.kindIndex()];
    return forkJoin({
      matrix: this.api.servicesMatrix(kind),
      rows: this.apis.for(type).lookup({ includeInactive: true, limit: 500 }),
    }).pipe(map(({ matrix, rows }) => ({ matrix, rows: visibleRows(rows, matrix) })));
  });

  protected readonly columns = computed(() => {
    const d = this.data.value();
    if (!d) return [];
    const active = this.branch.activeBranchId();
    return this.view() === 'branch' && active
      ? d.matrix.branches.filter((b) => b.id === active)
      : d.matrix.branches;
  });

  hasUnsavedChanges(): boolean {
    return !!this.matrix()?.hasUnsavedChanges();
  }

  protected beforeUnload(event: Event): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  /** The marks that are not saved go with their kind, so that is asked first. */
  protected async choose(index: number): Promise<void> {
    this.tabIndex.set(index);
    if (index === this.kindIndex()) return;
    if (this.hasUnsavedChanges() && !(await this.confirm.ask(UNSAVED))) {
      this.tabIndex.set(this.kindIndex());
      return;
    }
    this.kindIndex.set(index);
  }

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
        this.data.reload();
      },
      error: () => {
        this.saving.set(false);
        this.data.reload();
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
