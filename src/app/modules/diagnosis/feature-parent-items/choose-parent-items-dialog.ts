import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
import { LocalNamePipe, WaitsDirective, staysOpenWhile, TextLangDirective } from '@shared';
import { ParentItem, ParentItems } from '../data-access/parent-item-models';
import { ParentItemsApi } from '../data-access/parent-items.api';
import { diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

export interface ChooseParentItemsData {
  diagnosisId: string;
  parentItems: ParentItems;
  /** Gets the parent items when they were loaded again here, after someone else changed them. */
  reloaded: (latest: ParentItems) => void;
}

/** Refusals that mean the items changed meanwhile, and can still be chosen from. */
const CHANGED = new Map([
  ['common.concurrency_conflict', 'diagnosis.parentItems.conflict'],
  [
    'diagnosis.parent_items.item_not_in_diagnosis',
    'diagnosis.errors.parent_items.item_not_in_diagnosis',
  ],
]);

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
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.parentItems.choose' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <p class="muted">{{ 'diagnosis.parentItems.chooseHint' | transloco }}</p>
      <p class="muted">{{ 'diagnosis.parentItems.guardiansTold' | transloco }}</p>
      @for (s of sections(); track s.id) {
        <section [attr.aria-labelledby]="'parent-items-' + s.id">
          <h3 [id]="'parent-items-' + s.id">
            <bdi>{{ s.discipline | localName }}</bdi>
          </h3>
          @for (i of s.items; track i.itemId) {
            <div>
              <mat-checkbox
                [checked]="chosen().has(i.itemId)"
                (change)="choose(i.itemId, $event.checked)"
                ><bdi>{{ i | localName }}</bdi></mat-checkbox
              >
            </div>
          }
        </section>
      } @empty {
        <p class="muted" role="status">{{ 'diagnosis.parentItems.noItems' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (sections().length && !chosen().size) {
        <span class="muted" aria-hidden="true">{{ 'diagnosis.chooseOne' | transloco }}</span>
      }
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      @if (sections().length) {
        <button
          matButton="filled"
          type="button"
          [appWaits]="busy()"
          [notNow]="!chosen().size && 'diagnosis.chooseOne'"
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

  private readonly parentItems = signal(this.data.parentItems);
  protected readonly sections = computed(() => bySection(this.parentItems().items));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The ids of the chosen items. */
  protected readonly chosen = signal<ReadonlySet<string>>(
    new Set(this.data.parentItems.items.filter((i) => i.isChosen).map((i) => i.itemId)),
  );

  constructor() {
    staysOpenWhile(() => this.busy());
  }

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
    const { diagnosisId } = this.data;
    const parentItems = this.parentItems();
    // In the order of the page, not of the clicks.
    const ids = parentItems.items.map((i) => i.itemId).filter((id) => this.chosen().has(id));
    this.busy.set(true);
    this.error.set(null);
    this.api.choose(diagnosisId, parentItems.version, ids).subscribe({
      next: (saved) => this.ref.close({ parentItems: saved }),
      error: (e: ApiError) => {
        const changed = CHANGED.get(e.code);
        if (changed) {
          this.reload(changed);
          return;
        }
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }

  /** Shows the items as they are now with the ticks that still have one, and says why. Nothing is saved yet. */
  private reload(reason: string): void {
    this.api.parentItems(this.data.diagnosisId).subscribe({
      next: (latest) => {
        this.busy.set(false);
        this.error.set(reason);
        this.parentItems.set(latest);
        const ids = new Set(latest.items.map((i) => i.itemId));
        this.chosen.update((chosen) => new Set([...chosen].filter((id) => ids.has(id))));
        this.data.reloaded(latest);
      },
      // The ticks stay, and the next try is refused and loads again.
      error: () => {
        this.busy.set(false);
        this.error.set(reason);
      },
    });
  }
}
