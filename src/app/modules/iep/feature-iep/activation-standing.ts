import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { ApiError, objectiveFragment } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Loaded } from '@shared';
import { IepActivation, MissingPart, Obstacle } from '../data-access/activation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { ADD_OBJECTIVE_TITLE, PLACEMENT_TITLE, SESSION_SERVICES_TITLE } from './iep-titles';
import { Place, PlaceList } from './place-list';
import { sectionTitleId } from './section-card';

/**
 * How the open Draft stands before its activation, for who may activate it. It is read again whenever the page has another
 * IEP: after an edit, and after a change of the care team, which gives the IEP no new version.
 */
@Injectable()
export class ActivationStanding {
  private readonly api = inject(IepApi);
  private readonly store = inject(IepStore);
  private readonly read = new Loaded<IepActivation>(() => {
    const iep = this.store.iep();
    return iep?.canActivate ? this.api.activation(iep.id) : null;
  });
  readonly value = this.read.value.asReadonly();
  readonly failed = this.read.failed.asReadonly();

  constructor() {
    effect(() => {
      this.store.iep();
      untracked(() => this.read.reload());
    });
  }

  retry(): void {
    this.store.refresh();
  }

  /** Shows at once what a refusal names. */
  refusedWith({ code, args }: ApiError): void {
    if (code === 'iep.activation.incomplete') {
      this.show({ missing: (args?.['missing'] ?? []) as Obstacle[] });
    } else if (code === 'iep.activation.student_left') {
      this.show({ missing: ['StudentLeft'] });
    } else if (code === 'iep.activation.another_active') {
      this.show({ activeIepId: (args?.['activeIepId'] ?? null) as string | null });
    } else if (code === 'validation.failed') {
      // The day can have changed since the page was opened. No other refusal of the IEP reads it again.
      this.read.reload();
    }
  }

  private show(now: Partial<IepActivation>): void {
    this.read.value.update((known) => known && { ...known, ...now });
  }
}

/** The id of the place on the page where a missing part is put right. */
export function placeOf(part: MissingPart, iep: Iep): string {
  switch (part) {
    case 'Placement':
      return PLACEMENT_TITLE;
    case 'SessionService':
      return SESSION_SERVICES_TITLE;
    case 'ApprovedObjective': {
      const open = [...iep.academicServices, ...iep.skillServices]
        .flatMap((goal) => goal.objectives)
        .filter((o) => o.status !== 'Stopped' && o.status !== 'Mastered');
      // One that only needs a responsible person, else one to approve, else none is there yet.
      const nearest = open.find((o) => !o.isPending) ?? open[0];
      return nearest ? objectiveFragment(nearest.id) : ADD_OBJECTIVE_TITLE;
    }
    default:
      return sectionTitleId(part);
  }
}

/** Nothing on the page settles it, so it is told apart from the parts that are missing. */
export const hasStudentLeft = ({ missing }: IepActivation): boolean =>
  missing.includes('StudentLeft');

/** What stands in the way of the activation: that the student left, and each missing part, which leads to its place. */
@Component({
  selector: 'app-activation-obstacles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, PlaceList],
  template: `
    @if (studentLeft()) {
      <p class="alert alert-warning">{{ 'iep.activation.studentLeft' | transloco }}</p>
    }
    @if (places().length) {
      @if (hasIntro()) {
        <p>{{ 'iep.activation.stillNeeded' | transloco }}</p>
      }
      <app-place-list [places]="places()" (lead)="lead.emit($event)" />
    }
  `,
  styles: 'p { margin: 0 0 8px; }',
})
export class ActivationObstacles {
  private readonly store = inject(IepStore);
  readonly standing = input.required<IepActivation>();
  /** Off below a title that says the same. */
  readonly hasIntro = input(true);
  /** The id of the place to go to. */
  readonly lead = output<string>();

  protected readonly studentLeft = computed(() => hasStudentLeft(this.standing()));
  protected readonly places = computed((): Place[] => {
    const iep = this.store.iep();
    if (!iep) return [];
    return this.standing()
      .missing.filter((part) => part !== 'StudentLeft')
      .map((part) => ({
        id: placeOf(part, iep),
        textKey: `iep.activation.missing.${part}`,
      }));
  });
}
