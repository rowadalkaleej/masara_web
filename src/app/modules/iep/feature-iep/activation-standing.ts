import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, objectiveFragment } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Loaded } from '@shared';
import { IepActivation, MissingPart } from '../data-access/activation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { ADD_OBJECTIVE_TITLE, PLACEMENT_TITLE, SESSION_SERVICES_TITLE } from './iep-titles';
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
      this.show({ missing: (args?.['missing'] ?? []) as MissingPart[] });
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

/** What stands in the way of the activation: the Active IEP of the student, and each missing part, which leads to its place. */
@Component({
  selector: 'app-activation-obstacles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe],
  template: `
    @let s = standing();
    @if (s.activeIepId; as activeId) {
      <p>
        {{ 'iep.activation.anotherActive' | transloco }}
        <a [routerLink]="['/iep/ieps', activeId]">{{ 'iep.activation.openActive' | transloco }}</a>
      </p>
    }
    @if (s.missing.length) {
      <p>{{ 'iep.activation.stillNeeded' | transloco }}</p>
      <ul>
        @for (part of s.missing; track part) {
          <li>
            <button type="button" class="link-button" (click)="lead.emit(place(part))">
              {{ 'iep.activation.missing.' + part | transloco }}
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    ul {
      display: grid;
      gap: 8px;
      margin: 0;
      padding-inline-start: 20px;
    }
    .link-button {
      text-align: start;
    }
  `,
})
export class ActivationObstacles {
  private readonly store = inject(IepStore);
  readonly standing = input.required<IepActivation>();
  /** The id of the place to go to. */
  readonly lead = output<string>();

  protected place(part: MissingPart): string {
    return placeOf(part, this.store.iep()!);
  }
}
