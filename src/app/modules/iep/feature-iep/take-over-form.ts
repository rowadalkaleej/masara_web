import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective, Sentence } from '@shared';
import { map } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, IepCareTeamMember, IepObjective } from '../data-access/models';
import { IepSessionService, ProviderChanged } from '../data-access/service-models';
import { objectiveOf } from '../ui/free-points';
import { IepPersonPipe, IepTextPipe } from '../ui/iep-ui';
import { MemberSelect } from './member-select';

/** The objectives that the question is still about: somebody else can have given one away, or stopped it, meanwhile. */
export function leftToTakeOver(
  { previousProvider, objectivesOfPrevious }: ProviderChanged,
  iep: Iep,
): IepObjective[] {
  return objectivesOfPrevious
    .map(({ id }) => objectiveOf(iep, id))
    .filter(
      (o) =>
        !!o &&
        o.responsible?.id === previousProvider?.id &&
        o.status !== 'Stopped' &&
        o.status !== 'Mastered',
    ) as IepObjective[];
}

/** Asks who takes over the objectives of the previous provider of a service. Nobody has to. */
@Component({
  selector: 'app-take-over-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepPersonPipe,
    IepTextPipe,
    MemberSelect,
    MatButton,
    WaitsDirective,
    Sentence,
  ],
  template: `
    @let previous = changed().previousProvider | iepPerson;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form (submit)="$event.preventDefault(); save()" novalidate>
      <fieldset>
        <legend>
          <app-sentence key="iep.services.takeOver.title" [params]="{ name: previous }" />
        </legend>
        <p class="muted">
          <app-sentence key="iep.services.takeOver.hint" [params]="{ name: previous }" />
        </p>
        @for (o of objectives(); track o.id) {
          <app-member-select
            [members]="members()"
            [except]="changed().previousProvider?.id ?? null"
            [inputId]="'take-over-' + o.id"
            [label]="o.performance | iepText"
            [noneText]="'iep.services.takeOver.stays' | transloco: { name: previous }"
            [control]="controls().get(o.id)!"
          />
        }
        <button matButton="outlined" type="button" (click)="giveAll()">
          <app-sentence
            key="iep.services.takeOver.all"
            [params]="{ name: (service().provider | iepPerson) }"
          />
        </button>
      </fieldset>
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ 'iep.services.takeOver.later' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ 'iep.services.takeOver.send' | transloco }}
        </button>
      </div>
    </form>
  `,
  styles: `
    fieldset {
      display: grid;
      justify-items: start;
      gap: 12px;
      margin: 0;
      padding: 0;
      border: 0;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    legend {
      padding: 0;
      margin-block-end: 4px;
      font-weight: 700;
    }
    p {
      margin: 0;
    }
    app-member-select {
      inline-size: 100%;
      max-inline-size: 26rem;
    }
  `,
})
export class TakeOverForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  /** With its new provider. */
  readonly service = input.required<IepSessionService>();
  readonly changed = input.required<ProviderChanged>();
  readonly members = input.required<readonly IepCareTeamMember[]>();
  readonly closed = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly objectives = computed(() => {
    const iep = this.store.iep();
    return iep ? leftToTakeOver(this.changed(), iep) : [];
  });
  /** Who takes over, by the id of the objective. */
  protected readonly controls = computed(
    () =>
      new Map(
        this.changed().objectivesOfPrevious.map((o) => [
          o.id,
          new FormControl<string | null>(null),
        ]),
      ),
  );

  hasUnsavedChanges(): boolean {
    return this.takenOver().length > 0;
  }

  protected giveAll(): void {
    for (const control of this.controls().values()) control.setValue(this.service().provider.id);
  }

  protected save(): void {
    const takenOver = this.takenOver();
    if (!takenOver.length) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const { id, provider } = this.service();
    const changed = this.changed();
    this.store.save(
      (iep) => this.api.changeProvider(iep, id, provider.id, takenOver).pipe(map((a) => a.iep)),
      {
        done: () => this.closed.emit(),
        refused: (key) => this.error.set(key),
        stillShown: (iep) => iep.canEdit && leftToTakeOver(changed, iep).length > 0,
      },
    );
  }

  private takenOver() {
    return this.objectives().flatMap(({ id }) => {
      const responsibleId = this.controls().get(id)?.value;
      return responsibleId ? [{ objectiveId: id, responsibleId }] : [];
    });
  }
}
