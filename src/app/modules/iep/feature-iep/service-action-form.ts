import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, HasUnsavedChanges } from '@shared';
import { Observable, map } from 'rxjs';
import { ConfirmedDays, IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, IepCareTeamMember } from '../data-access/models';
import {
  IepSessionService,
  IepSupportService,
  ProviderChanged,
} from '../data-access/service-models';
import { sessionServiceOf, supportServiceOf } from '../ui/service-text';
import { numberControl } from './controls';
import { MemberSelect, withAccess } from './member-select';
import { notBefore } from './service-fields';
import { SessionsRemoval } from './sessions-removal';

export type SessionAction = 'provider' | 'total' | 'end';
export type SupportAction = 'end';

/** What a form is about: a service, with what is done with it. */
export type ServiceTask =
  | { action: SessionAction; session: IepSessionService }
  | { action: SupportAction; support: IepSupportService };

/** The limit is that of the API. */
const MAX_TOTAL = 10_000;

/** Whether the API still takes this. The IEP itself has to be open to changes too. */
export function maySend(task: ServiceTask): boolean {
  if ('session' in task) return task.action === 'total' || !task.session.hasEnded;
  return !task.support.hasEnded;
}

/** The same task with the service as it is now, or null when the IEP no longer has it. */
function taskNow(task: ServiceTask, iep: Iep): ServiceTask | null {
  if ('session' in task) {
    const session = sessionServiceOf(iep, task.session.id);
    return session ? { ...task, session } : null;
  }
  const support = supportServiceOf(iep, task.support.id);
  return support ? { ...task, support } : null;
}

/**
 * What a Supervisor does with one service: another provider, another total, or an end.
 * Closes with what the change of the provider leaves to ask.
 */
@Component({
  selector: 'app-service-action-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MemberSelect,
    MatButton,
    MatFormField,
    MatInput,
  ],
  template: `
    @let id = serviceId();
    @let action = task().action;
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <p class="muted">{{ 'iep.services.actions.' + action + '.hint' | transloco }}</p>
      @switch (action) {
        @case ('provider') {
          <app-member-select
            [members]="members()"
            [except]="session()?.provider?.id ?? null"
            [inputId]="'provider-' + id"
            [label]="'iep.services.provider' | transloco"
            [control]="form.controls.providerId"
          />
        }
        @case ('total') {
          <app-form-field
            [label]="'iep.services.total' | transloco"
            [for]="'total-' + id"
            [required]="true"
            [control]="form.controls.total"
          >
            <mat-form-field>
              <input
                matInput
                type="number"
                dir="ltr"
                aria-required="true"
                [id]="'total-' + id"
                formControlName="total"
              />
            </mat-form-field>
          </app-form-field>
          <!-- The way back takes the extra sessions off too. -->
          @if (session()?.isTotalByHand || session()?.extraSessions) {
            <button
              class="calculated"
              matButton="outlined"
              type="button"
              [disabled]="store.busy()"
              (click)="calculate()"
            >
              {{ 'iep.services.actions.total.calculate' | transloco }}
            </button>
          }
        }
        @case ('end') {
          <app-form-field
            [label]="'iep.services.lastDay' | transloco"
            [for]="'last-day-' + id"
            [required]="true"
            [control]="form.controls.lastDay"
          >
            <mat-form-field>
              <input
                matInput
                type="date"
                aria-required="true"
                [id]="'last-day-' + id"
                [min]="startDate()"
                formControlName="lastDay"
              />
            </mat-form-field>
          </app-form-field>
          @if (store.iep(); as iep) {
            <p class="muted note">{{ 'iep.services.addedByMistake.' + iep.status | transloco }}</p>
          }
        }
      }
      <div class="form-actions">
        <button matButton type="button" [disabled]="store.busy()" (click)="closed.emit(null)">
          {{ 'common.cancel' | transloco }}
        </button>
        @if (action !== 'provider' || hasOthers()) {
          <button matButton="filled" type="submit" [disabled]="store.busy()">
            {{ 'iep.services.actions.' + action + '.send' | transloco }}
          </button>
        }
      </div>
    </form>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    .note {
      margin: 12px 0 0;
    }
    mat-form-field {
      inline-size: 100%;
    }
    app-form-field,
    app-member-select {
      display: block;
      max-inline-size: 26rem;
    }
    .calculated {
      margin-block-start: 12px;
    }
  `,
})
export class ServiceActionForm implements OnInit, HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly removal = new SessionsRemoval();
  protected readonly store = inject(IepStore);

  readonly task = input.required<ServiceTask>();
  /** The care team, for another provider. */
  readonly members = input<readonly IepCareTeamMember[]>([]);
  /** With what became of another provider; null without it. */
  readonly closed = output<ProviderChanged | null>();

  protected readonly error = signal<string | null>(null);
  protected readonly session = computed(() => {
    const task = this.task();
    return 'session' in task ? task.session : null;
  });
  private readonly service = computed(() => {
    const task = this.task();
    return 'session' in task ? task.session : task.support;
  });
  protected readonly serviceId = computed(() => this.service().id);
  protected readonly startDate = computed(() => this.service().startDate);
  protected readonly hasOthers = computed(() =>
    withAccess(this.members()).some((m) => m.user.id !== this.session()?.provider.id),
  );
  protected readonly form = new FormGroup({
    providerId: new FormControl<string | null>(null, Validators.required),
    total: numberControl(1, MAX_TOTAL, Validators.required),
    lastDay: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBefore(() => this.startDate())],
    }),
  });

  ngOnInit(): void {
    const { providerId, total, lastDay } = this.form.controls;
    const asked = { provider: providerId, total, end: lastDay };
    const { action } = this.task();
    for (const control of Object.values(asked)) if (control !== asked[action]) control.disable();
    if (action === 'total') total.reset(this.session()?.totalSessions ?? null);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    // Somebody can have changed the start since.
    if (this.task().action === 'end') this.form.controls.lastDay.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    // A total that was worked out can be kept by hand as it is.
    if (this.session()?.isTotalByHand && this.task().action === 'total' && !this.form.dirty) {
      this.closed.emit(null);
      return;
    }
    const { providerId, total, lastDay } = this.form.getRawValue();
    const task = this.task();
    let changed: ProviderChanged | null = null;
    this.send(
      (iep, id, confirmed) => {
        switch (task.action) {
          case 'provider':
            return this.api.changeProvider(iep, id, providerId!, [], confirmed).pipe(
              map((answer) => {
                changed = answer;
                return answer.iep;
              }),
            );
          case 'total':
            return this.api.setTotalSessions(iep, id, total, confirmed);
          case 'end':
            return this.api.endService(
              iep,
              'session' in task ? 'session-services' : 'support-services',
              id,
              lastDay,
              confirmed,
            );
        }
      },
      () => this.closed.emit(changed),
    );
  }

  protected calculate(): void {
    this.send(
      (iep, id, confirmed) => this.api.setTotalSessions(iep, id, null, confirmed),
      () => this.closed.emit(null),
    );
  }

  private send(
    change: (iep: Iep, id: string, confirmed?: ConfirmedDays) => Observable<Iep>,
    done: () => void,
  ): void {
    this.error.set(null);
    const task = this.task();
    const id = this.serviceId();
    this.removal.save((iep, confirmed) => change(iep, id, confirmed), {
      done,
      refused: (key) => this.error.set(key),
      stillShown: (iep) => {
        const now = taskNow(task, iep);
        return iep.canEdit && !!now && maySend(now);
      },
    });
  }
}
