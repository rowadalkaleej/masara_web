import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  Tag,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { ObjectiveToCarry } from '../data-access/next-models';
import { IEP_STYLES, IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { ObjectiveFacts, StopFacts } from '../ui/objective-facts';
import { DialogFrame } from './dialog-frame';
import { Ticklist } from './ticklist';

/**
 * The objectives of the earlier IEP to tick, for the next one. The first time, "None goes on" is an answer of its own, and what is
 * still worked on is ticked beforehand. Afterwards nothing is, because what was left out then was left out on purpose. It closes
 * with true once an answer was saved.
 */
@Component({
  selector: 'app-carry-objectives-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    DialogFrame,
    IepPersonPipe,
    IepTextPipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    ObjectiveFacts,
    StopFacts,
    Tag,
    Ticklist,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <app-dialog-frame
      titleKey="iep.carriedOver.objectives.title"
      sendKey="iep.carriedOver.objectives.send"
      [error]="error()"
      [waits]="!offer.value() && !offer.failed()"
      [notNow]="nothingToSend()"
      (sent)="send(chosen())"
    >
      <p>{{ 'iep.carriedOver.objectives.hint' | transloco }}</p>
      <p>{{ 'iep.carriedOver.objectives.noMastered' | transloco }}</p>
      @if (offer.value(); as o) {
        @if (o.objectives.length) {
          <p role="status">
            {{ 'iep.carriedOver.objectives.ticked' | transloco: { n: chosen().length } }}
          </p>
          <app-ticklist
            [items]="o.objectives"
            [ticked]="ticked()"
            [onTheIep]="onTheIep()"
            [onlyOnce]="true"
            onTheIepKey="iep.carriedOver.objectives.onTheIep"
            (toggled)="tick($event.entry, $event.checked)"
          >
            <ng-template #name let-objective>
              <bdi>{{ objective.performance | iepText }}</bdi>
            </ng-template>
            <ng-template #about let-objective>
              @if (objective.status === 'Stopped') {
                <div>
                  <app-tag tone="neutral">{{
                    'iep.carriedOver.objectives.stopped' | transloco
                  }}</app-tag>
                </div>
              }
              @if (objective.stop; as stop) {
                <app-stop-facts [stop]="stop" />
              }
              <app-objective-facts [objective]="objective">
                <ng-container afterWording>
                  <dt>{{ 'iep.offer.goal' | transloco }}</dt>
                  <dd>
                    <bdi>{{ objective.domain | localName }}</bdi>&ngsp;
                    @if (objective.subject) {
                      · <bdi>{{ objective.subject | localName }}</bdi>
                    }
                  </dd>
                </ng-container>
                <dt>{{ 'iep.objectives.responsible' | transloco }}</dt>
                <dd>
                  @if (objective.responsible) {
                    <bdi>{{ objective.responsible | iepPerson }}</bdi>
                  } @else {
                    {{ 'iep.objectives.nobody' | transloco }}
                  }
                </dd>
                @if (objective.points.length) {
                  <dt>{{ 'iep.objectives.covers' | transloco }}</dt>
                  @for (point of objective.points; track $index) {
                    <dd>
                      <bdi>{{ point | iepText }}</bdi>
                    </dd>
                  }
                }
              </app-objective-facts>
            </ng-template>
          </app-ticklist>
        } @else {
          <p>{{ 'iep.carriedOver.objectives.empty' | transloco }}</p>
        }
      } @else if (offer.failed()) {
        <app-load-failed (retry)="offer.reload()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
      @if (isFirst() && offer.value()) {
        <button
          extraAction
          matButton="outlined"
          type="button"
          [appWaits]="store.busy()"
          (click)="send([])"
        >
          {{ 'iep.carriedOver.objectives.none' | transloco }}
        </button>
      }
    </app-dialog-frame>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      dd + dd {
        grid-column: 2;
      }
      @media (max-width: 600px) {
        dd + dd {
          grid-column: auto;
        }
      }
    `,
  ],
})
export class CarryObjectivesDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<CarryObjectivesDialog, boolean>>(MatDialogRef);
  protected readonly store = inject(IepStore);

  protected readonly error = signal<string | null>(null);
  private readonly iepId = this.store.iep()!.id;
  /** Read again after a refusal: an objective can have been mastered or taken since. */
  protected readonly offer = Loaded.following(() => {
    this.store.outdated();
    return this.api.carryOver(this.iepId);
  });
  /** Nobody has answered yet. */
  protected readonly isFirst = computed(() => !this.store.iep()?.carriedOver?.objectivesChosenAt);
  /** What somebody ticked or cleared, by id. It outlives another reading. */
  private readonly answers = signal<ReadonlyMap<string, boolean>>(new Map());

  private readonly offered = computed(() => this.offer.value()?.objectives ?? []);
  protected readonly onTheIep = computed(
    () =>
      new Set(
        this.offered()
          .filter((o) => o.objectiveId)
          .map((o) => o.id),
      ),
  );
  /** What is sent. */
  protected readonly chosen = computed(() =>
    this.offered()
      .filter((o) => !o.objectiveId && this.isTicked(o))
      .map((o) => o.id),
  );
  protected readonly nothingToSend = computed(() => {
    if (this.offer.failed()) return 'common.loadFailed';
    return !this.chosen().length && 'common.nothingChosen';
  });
  /** One that is here already has a tick too, and it stays. */
  protected readonly ticked = computed(() => new Set([...this.chosen(), ...this.onTheIep()]));

  constructor() {
    // Once something was ticked, only its buttons close it: a click beside it or the Escape key would lose it.
    staysOpenWhile(() => this.hasUnsavedChanges());
    // The page behind says why.
    effect(() => {
      if (!this.store.iep()?.carriedOver?.offersObjectives) this.ref.close();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.answers().size > 0;
  }

  protected tick({ id }: ObjectiveToCarry, isTicked: boolean): void {
    this.answers.update((all) => new Map(all).set(id, isTicked));
  }

  protected send(objectiveIds: readonly string[]): void {
    // After a refusal the list still has the ticks that were sent.
    this.answers.set(new Map(this.offered().map((o) => [o.id, this.isTicked(o)])));
    this.error.set(null);
    this.store.save((iep) => this.api.carryObjectivesOver(iep, objectiveIds), {
      done: () => this.ref.close(true),
      saidKey: objectiveIds.length
        ? 'iep.carriedOver.objectives.done'
        : 'iep.carriedOver.objectives.noneDone',
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!iep.carriedOver?.offersObjectives,
    });
  }

  private isTicked(o: ObjectiveToCarry): boolean {
    return this.answers().get(o.id) ?? (this.isFirst() && o.isTicked);
  }
}
