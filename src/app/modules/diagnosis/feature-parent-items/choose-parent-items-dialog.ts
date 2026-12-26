import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe } from '@shared';
import { ParentItem, ParentItems } from '../data-access/parent-item-models';
import { ParentItemsApi } from '../data-access/parent-items.api';
import { diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

export interface ChooseParentItemsData {
  diagnosisId: string;
  parentItems: ParentItems;
}

/** Closes with the parent items as they are now, or with the error when the page behind is out of date. */
export type ChooseParentItemsResult = { parentItems: ParentItems } | { error: ApiError };

/** The items of each section, in the order of the API. */
export function bySection(items: readonly ParentItem[]) {
  return [...new Map(items.map((i) => [i.sectionId, i.discipline]))].map(([id, discipline]) => ({
    id,
    discipline,
    items: items.filter((i) => i.sectionId === id),
  }));
}

/** A Supervisor chooses which skill items of the sections the guardian is asked to answer. */
@Component({
  selector: 'app-choose-parent-items-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatCheckbox,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.parentItems.choose' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <p class="muted">{{ 'diagnosis.parentItems.chooseHint' | transloco }}</p>
      @for (s of sections; track s.id) {
        <section [attr.aria-labelledby]="'parent-items-' + s.id">
          <h3 [id]="'parent-items-' + s.id">{{ s.discipline | localName }}</h3>
          @for (i of s.items; track i.itemId) {
            <div>
              <mat-checkbox
                [checked]="chosen().has(i.itemId)"
                (change)="choose(i.itemId, $event.checked)"
                >{{ i | localName }}</mat-checkbox
              >
            </div>
          }
        </section>
      } @empty {
        <p class="muted" role="status">{{ 'diagnosis.parentItems.noItems' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (sections.length && !chosen().size) {
        <span class="muted">{{ 'diagnosis.chooseOne' | transloco }}</span>
      }
      <button matButton type="button" mat-dialog-close [disabled]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      @if (sections.length) {
        <button
          matButton="filled"
          type="button"
          [disabled]="busy() || !chosen().size"
          (click)="save()"
        >
          {{ 'diagnosis.parentItems.save' | transloco }}
          <bdi dir="ltr">({{ chosen().size }})</bdi>
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0;
    }
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
  `,
})
export class ChooseParentItemsDialog {
  private readonly api = inject(ParentItemsApi);
  private readonly ref =
    inject<MatDialogRef<ChooseParentItemsDialog, ChooseParentItemsResult>>(MatDialogRef);
  private readonly data = inject<ChooseParentItemsData>(MAT_DIALOG_DATA);

  protected readonly sections = bySection(this.data.parentItems.items);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The ids of the chosen items. */
  protected readonly chosen = signal<ReadonlySet<string>>(
    new Set(this.data.parentItems.items.filter((i) => i.isChosen).map((i) => i.itemId)),
  );

  protected choose(id: string, checked: boolean): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected save(): void {
    if (this.busy()) return;
    const { diagnosisId, parentItems } = this.data;
    // In the order of the page, not of the clicks.
    const ids = parentItems.items.map((i) => i.itemId).filter((id) => this.chosen().has(id));
    this.busy.set(true);
    this.error.set(null);
    this.api.choose(diagnosisId, parentItems.version, ids).subscribe({
      next: (saved) => this.ref.close({ parentItems: saved }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
