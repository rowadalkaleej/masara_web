import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { DefinitionSummary } from '../../definitions/definition.models';
import { HasUnsavedChanges } from '../../guards/unsaved-changes.guard';
import { LocalNamePipe } from '../../pipes/local-name';
import { ConfirmService } from '../confirm-dialog/confirm.service';
import { WaitsDirective } from '../../directives/waits.directive';
import { focusAfterRemoval } from '../removal-focus/removal-focus';
import { TextLangDirective } from '../../directives/text-lang.directive';

export type SelectionStatus = 'Available' | 'TemporarilyUnavailable' | 'Discontinued';

export interface MatrixBranchColumn {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  canManage: boolean;
}

export interface MatrixSelection {
  branchId: string;
  definitionId: string;
  status: SelectionStatus;
  unavailableUntil?: string | null;
}

/** Cycle of a cell: none → Available → Temporarily unavailable → Discontinued → Available. */
const NEXT: Record<SelectionStatus | 'none', SelectionStatus> = {
  none: 'Available',
  Available: 'TemporarilyUnavailable',
  TemporarilyUnavailable: 'Discontinued',
  Discontinued: 'Available',
};

/**
 * Branch selections (services): definitions as rows, branches as columns, a status chip per cell.
 * Clicking a cell, or Space/Enter on it, moves it to the next status; arrow keys move between cells. Changes are
 * collected and saved together after a confirm that sums them up ("3 added, 1 discontinued"). A branch view is
 * the same matrix with one column.
 */
@Component({
  selector: 'app-selection-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, MatButton, WaitsDirective, TextLangDirective],
  template: `
    <div class="grid-frame">
      <table
        data-after-removal="add"
        class="matrix grid-table"
        role="grid"
        [attr.aria-label]="label()"
      >
        <thead>
          <tr>
            <th scope="col" class="sticky">{{ 'definitions.matrix.definition' | transloco }}</th>
            @for (b of branches(); track b.id) {
              <th scope="col">
                <span dir="ltr" class="mono">{{ b.code }}</span>
                <div class="branch-name">
                  <bdi>{{ b | localName }}</bdi>
                </div>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id; let r = $index) {
            <tr [class.muted]="!row.isEffectivelyActive">
              <th scope="row" class="sticky">
                <span dir="ltr" class="mono">{{ row.code }}</span>&ngsp;<bdi>{{
                  row | localName
                }}</bdi
                >&ngsp;
                @if (!row.isEffectivelyActive) {
                  <small>· {{ 'definitions.matrix.definitionInactive' | transloco }}</small>
                }
              </th>
              @for (b of branches(); track b.id; let c = $index) {
                <td>
                  <button
                    type="button"
                    class="cell"
                    [class]="'cell s-' + statusOf(b.id, row.id)"
                    [class.changed]="isChanged(b.id, row.id)"
                    [attr.data-row]="r"
                    [attr.data-col]="c"
                    [attr.data-cell]="b.code + ':' + row.code"
                    [disabled]="!b.canManage"
                    [attr.aria-disabled]="saving() || null"
                    (click)="cycle(b.id, row.id)"
                    (keydown)="navigate($event, r, c)"
                    [attr.aria-label]="
                      (row | localName) +
                      ', ' +
                      (b | localName) +
                      ': ' +
                      ('definitions.matrix.status.' + statusOf(b.id, row.id) | transloco)
                    "
                  >
                    {{ 'definitions.matrix.short.' + statusOf(b.id, row.id) | transloco }}
                  </button>
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="branches().length + 1" class="muted">
                {{ 'definitions.list.empty' | transloco }}
              </td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" class="sticky">{{ 'definitions.matrix.totals' | transloco }}</th>
            @for (b of branches(); track b.id) {
              <td class="total">{{ totals()[b.id] ?? 0 }}</td>
            }
          </tr>
        </tfoot>
      </table>
    </div>
    <div class="legend">
      @for (s of statuses; track s) {
        <span class="cell s-{{ s }} small">{{ 'definitions.matrix.short.' + s | transloco }}</span>
        {{ 'definitions.matrix.status.' + s | transloco }}
      }
    </div>
    @if (changes().length) {
      <div class="bar in-reach" role="status">
        <span>{{ 'definitions.matrix.summary' | transloco: summary() }}</span>
        <button matButton type="button" data-removes [appWaits]="saving()" (click)="discard()">
          {{ 'definitions.matrix.discard' | transloco }}
        </button>
        <button
          matButton="filled"
          type="button"
          data-removes
          [appWaits]="saving()"
          (click)="confirmSave()"
        >
          {{ 'common.save' | transloco }}
        </button>
      </div>
    }
  `,
  styles: `
    .matrix {
      border-collapse: separate;
      border-spacing: 0;
      min-inline-size: 100%;
    }
    th,
    td {
      padding: 6px 10px;
      border-block-end: 1px solid var(--color-border);
      text-align: center;
      font-size: 13px;
    }
    thead th {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
    }
    .sticky {
      position: sticky;
      inset-inline-start: 0;
      background: var(--color-surface);
      text-align: start;
      min-inline-size: 16rem;
      z-index: 2;
      font-weight: 500;
    }
    thead .sticky {
      background: var(--color-primary);
    }
    .branch-name {
      font-weight: 400;
      font-size: 12px;
    }
    .cell {
      min-inline-size: 2.5rem;
      block-size: 28px;
      border-radius: 999px;
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      cursor: pointer;
      font-weight: 600;
    }
    .cell:disabled {
      cursor: default;
      opacity: 0.8;
    }
    .cell.small {
      min-inline-size: 1.75rem;
      block-size: 22px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-inline: 8px 4px;
    }
    .s-Available {
      background: var(--color-success-soft);
      color: var(--color-success);
    }
    .s-TemporarilyUnavailable {
      background: var(--color-warning-soft);
      color: var(--color-warning);
    }
    .s-Discontinued {
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
    }
    .changed {
      outline: 2px solid var(--color-gold);
      outline-offset: 1px;
    }
    .total {
      font-weight: 700;
    }
    .legend {
      margin-block: 8px;
      font-size: 12px;
      color: var(--color-text-muted);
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
      box-shadow: 0 -2px 8px rgb(0 0 0 / 6%);
    }
    .bar span {
      margin-inline-end: auto;
    }
  `,
})
export class SelectionMatrix implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  readonly rows = input.required<readonly DefinitionSummary[]>();
  readonly branches = input.required<readonly MatrixBranchColumn[]>();
  readonly cells = input.required<readonly MatrixSelection[]>();
  readonly label = input('');
  readonly saving = input(false);
  readonly save = output<MatrixSelection[]>();

  protected readonly statuses: SelectionStatus[] = [
    'Available',
    'TemporarilyUnavailable',
    'Discontinued',
  ];
  private readonly pending = signal<Map<string, SelectionStatus>>(new Map());

  private readonly saved = computed(
    () => new Map(this.cells().map((c) => [key(c.branchId, c.definitionId), c.status] as const)),
  );

  protected readonly changes = computed(() =>
    [...this.pending().entries()]
      .filter(([k, s]) => this.saved().get(k) !== s)
      .map(([k, status]) => {
        const [branchId, definitionId] = k.split('|');
        return { branchId, definitionId, status };
      }),
  );

  protected readonly totals = computed(() => {
    const totals: Record<string, number> = {};
    for (const b of this.branches()) {
      totals[b.id] = this.rows().filter((r) => this.statusOf(b.id, r.id) === 'Available').length;
    }
    return totals;
  });

  protected readonly summary = computed(() => {
    let added = 0;
    let unavailable = 0;
    let discontinued = 0;
    for (const c of this.changes()) {
      if (c.status === 'Discontinued') discontinued++;
      else if (c.status === 'TemporarilyUnavailable') unavailable++;
      else added++;
    }
    return { added, unavailable, discontinued };
  });

  constructor() {
    focusAfterRemoval(this.pending);
  }

  hasUnsavedChanges(): boolean {
    return this.changes().length > 0;
  }

  statusOf(branchId: string, definitionId: string): SelectionStatus | 'none' {
    const k = key(branchId, definitionId);
    return this.pending().get(k) ?? this.saved().get(k) ?? 'none';
  }

  protected isChanged(branchId: string, definitionId: string): boolean {
    const k = key(branchId, definitionId);
    return this.pending().has(k) && this.pending().get(k) !== this.saved().get(k);
  }

  /** Waits like `[appWaits]`, which brings a tooltip for each of hundreds of cells. */
  protected cycle(branchId: string, definitionId: string): void {
    if (this.saving()) return;
    const next = NEXT[this.statusOf(branchId, definitionId)];
    this.pending.update((m) => new Map(m).set(key(branchId, definitionId), next));
  }

  protected navigate(event: KeyboardEvent, row: number, col: number): void {
    const rtl = getComputedStyle(this.host.nativeElement).direction === 'rtl';
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, rtl ? 1 : -1],
      ArrowRight: [0, rtl ? -1 : 1],
    };
    const move = moves[event.key];
    if (!move) {
      return;
    }
    event.preventDefault();
    const target = this.host.nativeElement.querySelector<HTMLButtonElement>(
      `[data-row="${row + move[0]}"][data-col="${col + move[1]}"]`,
    );
    target?.focus();
  }

  protected discard(): void {
    this.pending.set(new Map());
  }

  /** Called by the page after a successful save. */
  reset(): void {
    this.pending.set(new Map());
  }

  protected async confirmSave(): Promise<void> {
    const s = this.summary();
    const ok = await this.confirm.ask({
      titleKey: 'definitions.matrix.confirmTitle',
      messageKey: 'definitions.matrix.confirmMessage',
      params: s,
    });
    if (ok) {
      this.save.emit(this.changes());
    }
  }
}

function key(branchId: string, definitionId: string): string {
  return `${branchId}|${definitionId}`;
}
