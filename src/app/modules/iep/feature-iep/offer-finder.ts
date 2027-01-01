import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  contentChild,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, LoadedView, LocalNamePipe, hasWords, Sentence } from '@shared';
import { IepStore } from '../data-access/iep.store';

/** How many entries are drawn at first, and how many more on demand. */
const STEP = 20;

/** What the catalog offers: the entries for the Age range of the IEP and for all ages, and those of other ages. */
export interface ByAge<T> {
  fitting: readonly T[];
  others: readonly T[];
}

/** A long list, drawn in steps. */
@Component({
  selector: 'app-offer-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, MatButton],
  template: `
    <ng-container *ngTemplateOutlet="list(); context: { $implicit: drawn() }" />
    @if (left(); as n) {
      <button matButton type="button" (click)="more()">
        {{ 'iep.offer.more' | transloco: { n } }}
      </button>
    }
  `,
})
export class OfferSteps<T> {
  readonly items = input.required<readonly T[]>();
  readonly list = input.required<TemplateRef<{ $implicit: readonly T[] }>>();

  /** Another search starts from the top again. */
  private readonly size = linkedSignal({ source: this.items, computation: () => STEP });
  protected readonly drawn = computed(() => this.items().slice(0, this.size()));
  protected readonly left = computed(() => this.items().length - this.drawn().length);

  protected more(): void {
    this.size.update((n) => n + STEP);
  }
}

/**
 * Finds an entry in what the catalog offers for the open IEP: a search by text, how many there are, and those of other ages
 * on demand. How the entries look is for the `ng-template` in it, which gets a list of them.
 */
@Component({
  selector: 'app-offer-finder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    FormField,
    LoadFailed,
    LocalNamePipe,
    OfferSteps,
    MatFormField,
    MatInput,
    MatSlideToggle,
    Sentence,
  ],
  template: `
    @let texts = textKey();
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
    @if (offer().value(); as o) {
      <p class="muted">
        @if (store.iep()?.ageRange; as range) {
          <app-sentence [key]="texts + '.narrowed'" [params]="{ range: range | localName }" />
        } @else {
          {{ texts + '.noRange' | transloco }}
        }
      </p>
      <p class="muted count" role="status">
        {{ texts + '.found' | transloco: { n: fitting().length } }}
      </p>
      <app-offer-steps [items]="fitting()" [list]="list()" />
      @if (!fitting().length) {
        <p>{{ (term().trim() ? texts + '.noMatch' : emptyKey()) | transloco }}</p>
      }
      @if (o.others.length) {
        <div class="others">
          <mat-slide-toggle [checked]="showsOthers()" (change)="showsOthers.set($event.checked)">
            {{ texts + '.showOthers' | transloco: { n: others().length } }}
          </mat-slide-toggle>
          @if (showsOthers()) {
            <app-offer-steps [items]="others()" [list]="list()" />
          }
        </div>
      }
    } @else if (offer().failed()) {
      <app-load-failed (retry)="offer().reload()" />
    } @else {
      <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      inline-size: 100%;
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
export class OfferFinder<T> {
  protected readonly store = inject(IepStore);

  readonly offer = input.required<LoadedView<ByAge<T>>>();
  /** The texts of an entry that are searched. */
  readonly wordsOf = input.required<(entry: T) => readonly (string | null | undefined)[]>();
  /** Where the texts about what is offered are. */
  readonly textKey = input.required<string>();
  /** Says that nothing is offered. */
  readonly emptyKey = input.required<string>();

  protected readonly list =
    contentChild.required<TemplateRef<{ $implicit: readonly T[] }>>(TemplateRef);
  protected readonly term = signal('');
  protected readonly showsOthers = signal(false);
  protected readonly fitting = computed(() => this.found(this.offer().value()?.fitting));
  protected readonly others = computed(() => this.found(this.offer().value()?.others));

  private found(entries: readonly T[] = []): T[] {
    const words = this.wordsOf();
    return entries.filter((e) => hasWords(words(e), this.term()));
  }
}
