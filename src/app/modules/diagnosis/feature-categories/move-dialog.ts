import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe } from '@shared';
import { CategoryItem, CategoryNode } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { diagnosisErrorKey } from '../ui/dx-ui';
import { allNodes, moveBlock } from './tree';

export interface MoveDialogData {
  item: CategoryItem;
  node: CategoryNode;
  tree: CategoryNode[];
}

const TOP = '__top__';

/** Moves a category with its sub-tree under another parent or to the top. Parents that would make a cycle or pass
 * three levels are shown disabled with the reason (frontend.md §3.1). */
@Component({
  selector: 'app-dx-move-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ 'diagnosis.categories.moveTitle' | transloco: { name: (data.item | localName) } }}
    </h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <p id="move-label">{{ 'diagnosis.categories.moveHint' | transloco }}</p>
      <mat-radio-group
        class="targets"
        aria-labelledby="move-label"
        [ngModel]="target()"
        (ngModelChange)="target.set($event)"
      >
        <mat-radio-button [value]="top">{{
          'diagnosis.categories.top' | transloco
        }}</mat-radio-button>
        @for (o of options(); track o.node.id) {
          <mat-radio-button
            [value]="o.node.id"
            [disabled]="!!o.block"
            [style.padding-inline-start.px]="(o.node.level - 1) * 24"
          >
            <span dir="ltr" class="mono">{{ o.node.code }}</span> · {{ o.node | localName }}
            @if (o.block) {
              <small class="why">{{
                'diagnosis.categories.moveBlock.' + o.block | transloco
              }}</small>
            }
          </mat-radio-button>
        }
      </mat-radio-group>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button matButton="filled" type="button" [disabled]="busy() || unchanged()" (click)="save()">
        {{ 'diagnosis.categories.move' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .targets {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .why {
      margin-inline-start: 8px;
      color: var(--color-text-muted);
    }
    .mono {
      font-family: ui-monospace, monospace;
      font-size: 13px;
    }
  `,
})
export class MoveDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject(MatDialogRef<MoveDialog, boolean>);
  protected readonly data = inject<MoveDialogData>(MAT_DIALOG_DATA);
  protected readonly top = TOP;
  protected readonly target = signal<string>(this.data.item.parentId ?? TOP);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly options = computed(() =>
    allNodes(this.data.tree).map((node) => ({ node, block: moveBlock(node, this.data.node) })),
  );
  protected readonly unchanged = computed(() => this.target() === (this.data.item.parentId ?? TOP));

  protected save(): void {
    const parentId = this.target() === TOP ? null : this.target();
    this.busy.set(true);
    this.error.set(null);
    this.api.moveCategory(this.data.item, parentId).subscribe({
      next: () => this.ref.close(true),
      error: (e: ApiError) => {
        this.busy.set(false);
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
