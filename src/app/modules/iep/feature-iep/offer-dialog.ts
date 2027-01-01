import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { Loaded, LocalNamePipe, WaitsDirective, staysOpenWhile, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { ForPoints, freePoints } from '../ui/free-points';
import { OfferFinder } from './offer-finder';
import { OfferList, PickedOffer } from './offer-list';
import { objectiveWords } from './offer-search';

/**
 * What the catalog offers for some points, or for the student: those of the Age range of the IEP and of all ages, and the
 * others on demand. Picking one puts it on the IEP. Closes with `write` when the reader would rather use their own words.
 */
@Component({
  selector: 'app-offer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    OfferFinder,
    OfferList,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (points.length ? 'iep.offer.titleForPoints' : 'iep.offer.title') | transloco }}
    </h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (points.length) {
        <ul class="points">
          @for (p of points; track p.id) {
            <li>
              <bdi>{{ p | localName }}</bdi>
            </li>
          }
        </ul>
      }
      <app-offer-finder
        textKey="iep.offer"
        [emptyKey]="points.length > 1 ? 'iep.offer.noneForAll' : 'iep.offer.none'"
        [offer]="byAge"
        [wordsOf]="wordsOf"
      >
        <ng-template let-objectives>
          <app-offer-list
            [objectives]="objectives"
            [points]="points"
            [free]="free()"
            [busy]="store.busy()"
            (picked)="pick($event)"
          />
        </ng-template>
      </app-offer-finder>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button matButton="outlined" type="button" mat-dialog-close="write" [appWaits]="store.busy()">
        {{ 'iep.ownText.write' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .points {
      margin: 0 0 16px;
      padding-inline-start: 24px;
      overflow-wrap: anywhere;
    }
  `,
})
export class OfferDialog {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<OfferDialog, 'write'>>(MatDialogRef);
  protected readonly points = inject<ForPoints>(MAT_DIALOG_DATA).points;
  protected readonly store = inject(IepStore);

  protected readonly wordsOf = objectiveWords;
  protected readonly error = signal<string | null>(null);
  private readonly iepId = this.store.iep()!.id;
  /** Read again after a refusal: it was out of date. */
  private readonly offer = Loaded.following(() => {
    this.store.outdated();
    return this.api.objectiveOffer(
      this.iepId,
      this.points.map((p) => p.id),
    );
  });
  protected readonly byAge = this.offer.map((o) => ({
    fitting: o.objectives,
    others: o.otherAges,
  }));
  protected readonly free = computed(() => {
    const iep = this.store.iep();
    return iep ? freePoints(iep) : [];
  });

  constructor() {
    staysOpenWhile(() => this.store.busy());
    // The page behind says why.
    effect(() => {
      if (!this.mayPick(this.store.iep())) this.ref.close();
    });
  }

  protected pick({ objectiveId, pointIds }: PickedOffer): void {
    this.error.set(null);
    this.store.save((iep) => this.api.addObjective(iep, objectiveId, pointIds), {
      done: () => this.ref.close(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => this.mayPick(iep),
    });
  }

  /** Somebody else can have been faster: the points still have to wait. */
  private mayPick(iep: Iep | null): boolean {
    if (!iep?.canAddObjective) return false;
    const free = new Set(freePoints(iep).map((p) => p.id));
    return this.points.every((p) => free.has(p.id));
  }
}
