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
import { AppDatePipe, HasUnsavedChanges, LoadFailed, Loaded, LocalNamePipe, Tag } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { ObjectiveToCarry } from '../data-access/next-models';
import { IEP_STYLES, IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { MeasureText } from '../ui/measure-text';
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
    AppDatePipe,
    DialogFrame,
    IepPersonPipe,
    IepTextPipe,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    MeasureText,
    Tag,
    Ticklist,
  ],
  template: `
    <app-dialog-frame
      titleKey="iep.carriedOver.objectives.title"
      sendKey="iep.carriedOver.objectives.send"
      [error]="error()"
      [ready]="chosen().length > 0"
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
                  <app-tag tone="warning">{{
                    'iep.carriedOver.objectives.stopped' | transloco
                  }}</app-tag>
                </div>
              }
              <dl class="fields">
                @if (objective.stop; as stop) {
                  <dt>{{ 'iep.objectives.stopReason' | transloco }}</dt>
                  <dd>
                    <p class="text">
                      <bdi>{{ stop.reason }}</bdi>
                    </p>
                    <span class="muted"
                      >{{ stop.by | iepPerson }} · <bdi>{{ stop.at | appDate }}</bdi></span
                    >
                  </dd>
                }
                @if (objective.condition | iepText; as condition) {
                  <dt>{{ 'iep.objectives.condition' | transloco }}</dt>
                  <dd>
                    <bdi>{{ condition }}</bdi>
                  </dd>
                }
                @if (objective.criterion | iepText; as criterion) {
                  <dt>{{ 'iep.objectives.criterion' | transloco }}</dt>
                  <dd>
                    <bdi>{{ criterion }}</bdi>
                  </dd>
                }
                <dt>{{ 'iep.offer.goal' | transloco }}</dt>
                <dd>
                  {{ objective.domain | localName }}
                  @if (objective.subject) {
                    · {{ objective.subject | localName }}
                  }
                </dd>
                <dt>{{ 'iep.objectives.baseline' | transloco }}</dt>
                <dd>
                  @if (objective.baseline === null) {
                    {{ 'iep.objectives.noBaseline' | transloco }}
                  } @else {
                    <app-measure-text
                      [value]="objective.baseline"
                      [type]="objective.measurementType"
                      [unit]="objective.unit"
                    />
                    @if (objective.baselineOn) {
                      · <bdi>{{ objective.baselineOn | appDate }}</bdi>
                    }
                  }
                </dd>
                <dt>{{ 'iep.objectives.target' | transloco }}</dt>
                <dd>
                  <app-measure-text
                    [value]="objective.target"
                    [type]="objective.measurementType"
                    [unit]="objective.unit"
                  />
                  @if (objective.direction) {
                    · {{ 'iep.directions.' + objective.direction | transloco }}
                  }
                </dd>
                <dt>{{ 'iep.objectives.responsible' | transloco }}</dt>
                <dd>
                  @if (objective.responsible) {
                    {{ objective.responsible | iepPerson }}
                  } @else {
                    {{ 'iep.objectives.nobody' | transloco }}
                  }
                </dd>
                @if (objective.points.length) {
                  <dt>{{ 'iep.objectives.covers' | transloco }}</dt>
                  @for (point of objective.points; track $index) {
                    <dd>{{ point | iepText }}</dd>
                  }
                }
              </dl>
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
          [disabled]="store.busy()"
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
      .text {
        margin: 0;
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
  /** One that is here already has a tick too, and it stays. */
  protected readonly ticked = computed(() => new Set([...this.chosen(), ...this.onTheIep()]));

  constructor() {
    // Once something was ticked, only its buttons close it: a click beside it or the Escape key would lose it.
    effect(() => {
      this.ref.disableClose = this.hasUnsavedChanges();
    });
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
