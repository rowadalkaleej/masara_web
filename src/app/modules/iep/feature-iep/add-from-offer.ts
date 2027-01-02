import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  computed,
  contentChild,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  LoadedView,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepEntry } from '../data-access/models';
import { ByAge, OfferFinder } from './offer-finder';

/** A ticked entry, with what was chosen for it while it was ticked. */
export interface Ticked<E extends IepEntry> {
  entry: E;
}

/**
 * The whole of a dialog that adds several entries to the IEP: they are ticked together in what the catalog offers, and then
 * filled in and saved one after the other. What was saved stays when the rest is left. The dialog gives it two templates:
 * `#list` shows entries to tick, and `#form` fills in one that was ticked and calls `next` when it is saved or skipped.
 */
@Component({
  selector: 'app-add-from-offer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    LocalNamePipe,
    OfferFinder,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let texts = textKey();
    @let offerTexts = offerKey();
    <h2 mat-dialog-title>{{ texts + '.title' | transloco }}</h2>
    <mat-dialog-content>
      @if (queue(); as steps) {
        <!-- A form for each, so that nothing of the one before is left in it. -->
        @for (step of [steps[at()]]; track step.entry.id) {
          <h3 #heading tabindex="-1">
            {{ offerTexts + '.step' | transloco: { n: at() + 1, of: steps.length } }}
            <bdi>{{ step.entry | localName }}</bdi>
          </h3>
          <ng-container *ngTemplateOutlet="form(); context: { $implicit: step }" />
        }
      } @else {
        <p class="muted">{{ texts + '.dialogHint' | transloco }}</p>
        <app-offer-finder
          [textKey]="offerTexts"
          [emptyKey]="offerTexts + '.none'"
          [offer]="offer()"
          [wordsOf]="wordsOf()"
        >
          <ng-template let-entries>
            <ng-container *ngTemplateOutlet="list(); context: { $implicit: entries }" />
          </ng-template>
        </app-offer-finder>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (!queue()) {
        <span class="muted" id="offer-ticked" role="status">
          @if (ticked().size) {
            {{
              offerTexts + (allReady() ? '.ticked' : '.chooseType')
                | transloco: { n: ticked().size }
            }}
          }
        </span>
      }
      <button matButton type="button" mat-dialog-close [appWaits]="store.busy()">
        {{ (at() ? offerTexts + '.leaveRest' : 'common.cancel') | transloco }}
      </button>
      @if (!queue()) {
        <button
          matButton="filled"
          type="button"
          [appWaits]="false"
          [notNow]="!ticked().size ? 'common.nothingChosen' : !allReady() && '#offer-ticked'"
          (click)="fillIn()"
        >
          {{ offerTexts + '.fillIn' | transloco }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    :host {
      display: contents;
    }
    h3 {
      margin: 0 0 4px;
      font-size: 17px;
      line-height: 24px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0 0 16px;
    }
    mat-dialog-actions {
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class AddFromOffer<E extends IepEntry, K extends Ticked<E>> implements HasUnsavedChanges {
  private readonly injector = inject(Injector);
  private readonly ref = inject<MatDialogRef<unknown>>(MatDialogRef);
  protected readonly store = inject(IepStore);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** Where the title and the hint are. */
  readonly textKey = input.required<string>();
  /** Where the texts about what is offered are. */
  readonly offerKey = input.required<string>();
  readonly offer = input.required<LoadedView<ByAge<E>>>();
  readonly wordsOf = input.required<(entry: E) => readonly (string | null | undefined)[]>();
  /** Whether everything was chosen that has to be known before a ticked one is filled in. */
  readonly isReady = input<(ticked: K) => boolean>(() => true);
  /** The API still lets the caller add something. Without it the dialog closes, and the page behind says why. */
  readonly mayAdd = input.required<boolean>();

  protected readonly list = contentChild.required<TemplateRef<{ $implicit: readonly E[] }>>('list');
  protected readonly form = contentChild.required<TemplateRef<{ $implicit: K }>>('form');

  private readonly chosen = signal<ReadonlyMap<string, K>>(new Map());
  /** By the id of the entry, in the order they were ticked. */
  readonly ticked = this.chosen.asReadonly();
  protected readonly allReady = computed(() => [...this.ticked().values()].every(this.isReady()));
  /** What is filled in; null while entries are ticked. */
  protected readonly queue = signal<readonly K[] | null>(null);
  protected readonly at = signal(0);

  constructor() {
    effect(() => {
      if (!this.mayAdd()) this.ref.close();
    });
    // Once something was ticked, only its button closes it: a click beside it or the Escape key would lose it.
    staysOpenWhile(() => this.hasUnsavedChanges());
  }

  hasUnsavedChanges(): boolean {
    return this.ticked().size > 0;
  }

  /** Ticks an entry, or changes what was chosen for it. */
  tick(ticked: K): void {
    this.chosen.update((all) => new Map(all).set(ticked.entry.id, ticked));
  }

  untick({ id }: E): void {
    this.chosen.update((all) => new Map([...all].filter(([ticked]) => ticked !== id)));
  }

  /** The one before was saved, or skipped. */
  next(): void {
    if (this.at() + 1 === this.queue()!.length) {
      this.ref.close();
      return;
    }
    this.at.update((n) => n + 1);
    this.focusStep();
  }

  protected fillIn(): void {
    this.queue.set([...this.ticked().values()]);
    this.focusStep();
  }

  private focusStep(): void {
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }
}
