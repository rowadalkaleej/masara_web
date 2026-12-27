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
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, Loaded, LocalNamePipe } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, OfferedObjective } from '../data-access/models';
import { ForPoints, freePoints } from '../ui/free-points';
import { OfferList, PickedOffer } from './offer-list';
import { matchesOffer } from './offer-search';

/**
 * What the catalog offers for some points, or for the student: those of the Age range of the IEP and of all ages, and the
 * others on demand. Picking one puts it on the IEP. Closes with `write` when the reader would rather use their own words.
 */
@Component({
  selector: 'app-offer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    FormField,
    LoadFailed,
    LocalNamePipe,
    OfferList,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatSlideToggle,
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
            <li>{{ p | localName }}</li>
          }
        </ul>
      }
      <app-form-field [label]="'iep.offer.search' | transloco" for="offer-search">
        <mat-form-field>
          <input
            #search
            matInput
            id="offer-search"
            type="search"
            dir="auto"
            autocomplete="off"
            (input)="term.set(search.value)"
          />
        </mat-form-field>
      </app-form-field>
      @if (offer.value(); as o) {
        <p class="muted">
          @if (store.iep()?.ageRange; as range) {
            {{ 'iep.offer.narrowed' | transloco: { range: range | localName } }}
          } @else {
            {{ 'iep.offer.noRange' | transloco }}
          }
        </p>
        <p class="muted count" role="status">
          {{ 'iep.offer.found' | transloco: { n: fitting().length } }}
        </p>
        <app-offer-list
          [objectives]="fitting()"
          [points]="points"
          [free]="free()"
          [busy]="store.busy()"
          (picked)="pick($event)"
        />
        @if (!fitting().length) {
          <p>{{ emptyKey() | transloco }}</p>
        }
        @if (o.otherAgesCount) {
          <div class="others">
            <mat-slide-toggle [checked]="showsOthers()" (change)="showsOthers.set($event.checked)">
              {{ 'iep.offer.showOthers' | transloco: { n: others().length } }}
            </mat-slide-toggle>
            @if (showsOthers()) {
              <app-offer-list
                [objectives]="others()"
                [points]="points"
                [free]="free()"
                [busy]="store.busy()"
                (picked)="pick($event)"
              />
            }
          </div>
        }
      } @else if (offer.failed()) {
        <app-load-failed (retry)="offer.reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="store.busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      <button matButton="outlined" type="button" mat-dialog-close="write" [disabled]="store.busy()">
        {{ 'iep.ownText.write' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
    .points {
      margin: 0 0 16px;
      padding-inline-start: 20px;
      overflow-wrap: anywhere;
    }
    p {
      margin: 12px 0 0;
    }
    .count {
      margin-block-start: 0;
    }
    .others {
      margin-block-start: 16px;
    }
  `,
})
export class OfferDialog {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<OfferDialog, 'write'>>(MatDialogRef);
  protected readonly points = inject<ForPoints>(MAT_DIALOG_DATA).points;
  protected readonly store = inject(IepStore);

  protected readonly term = signal('');
  protected readonly showsOthers = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly iepId = this.store.iep()!.id;
  /** Read again after a refusal: it was out of date. */
  protected readonly offer = Loaded.following(() => {
    this.store.outdated();
    return this.api.objectiveOffer(
      this.iepId,
      this.points.map((p) => p.id),
    );
  });
  protected readonly free = computed(() => {
    const iep = this.store.iep();
    return iep ? freePoints(iep) : [];
  });
  protected readonly fitting = computed(() => this.found(this.offer.value()?.objectives));
  protected readonly others = computed(() => this.found(this.offer.value()?.otherAges));
  protected readonly emptyKey = computed(() =>
    this.term().trim()
      ? 'iep.offer.noMatch'
      : this.points.length > 1
        ? 'iep.offer.noneForAll'
        : 'iep.offer.none',
  );

  constructor() {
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

  private found(objectives: readonly OfferedObjective[] = []): OfferedObjective[] {
    return objectives.filter((o) => matchesOffer(o, this.term()));
  }
}
