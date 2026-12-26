import { Injectable, Injector, OnDestroy, computed, inject, signal } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { HasUnsavedChanges } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepPoint } from '../data-access/models';
import { ForPoints, freePointsByGoal } from '../ui/free-points';
import { OfferDialog } from './offer-dialog';
import { WriteObjectiveDialog } from './write-objective-dialog';

/** Adds objectives to the open IEP: which points are chosen, and the dialogs. Provided by the plan. */
@Injectable()
export class ObjectiveAdder implements HasUnsavedChanges, OnDestroy {
  private readonly dialog = inject(MatDialog);
  /** Of the plan, so that the dialogs get the store of its page. */
  private readonly injector = inject(Injector);
  private readonly store = inject(IepStore);
  private writing?: MatDialogRef<WriteObjectiveDialog>;

  readonly canAdd = computed(() => !!this.store.iep()?.canAddObjective);
  /** Which points can get an objective, by the id of their goal. */
  readonly free = computed(() => {
    const iep = this.store.iep();
    return iep ? freePointsByGoal(iep) : new Map<string, IepPoint[]>();
  });
  private readonly all = computed(() => [...this.free().values()].flat());
  readonly canCombine = computed(() => this.canAdd() && this.all().length > 1);

  private readonly ticked = signal<ReadonlySet<string>>(new Set());
  /** The ticked points that still can get an objective. */
  readonly chosen = computed(() =>
    this.canAdd() ? this.all().filter((p) => this.ticked().has(p.id)) : [],
  );

  isChosen(id: string): boolean {
    return this.ticked().has(id);
  }

  choose(id: string, checked: boolean): void {
    this.ticked.update((ticked) => {
      const next = new Set(ticked);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  clear(): void {
    this.ticked.set(new Set());
  }

  /** Opens what the catalog offers for these points, or for the student when there are none. */
  pick(points: readonly IepPoint[] = []): void {
    this.dialog
      .open<OfferDialog, ForPoints, 'write'>(OfferDialog, {
        width: '56rem',
        maxWidth: 'calc(100vw - 32px)',
        injector: this.injector,
        data: { points },
      })
      .afterClosed()
      .subscribe((next) => {
        if (next === 'write') this.write(points);
      });
  }

  write(points: readonly IepPoint[] = []): void {
    this.writing = this.dialog.open<WriteObjectiveDialog, ForPoints>(WriteObjectiveDialog, {
      width: '56rem',
      maxWidth: 'calc(100vw - 32px)',
      injector: this.injector,
      // The guard of the page asks first when something was typed in it.
      closeOnNavigation: false,
      data: { points },
    });
    this.writing.afterClosed().subscribe(() => (this.writing = undefined));
  }

  hasUnsavedChanges(): boolean {
    return !!this.writing?.componentInstance?.hasUnsavedChanges();
  }

  ngOnDestroy(): void {
    this.writing?.close();
  }
}
