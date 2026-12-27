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
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, IepCareTeamMember, NOTE_MAX } from '../data-access/models';
import {
  IepSessionService,
  IepSupportService,
  ProviderChanged,
} from '../data-access/service-models';
import { sessionServiceOf, supportServiceOf } from '../ui/service-text';
import { numberControl } from './controls';
import { MemberSelect, withAccess } from './member-select';
import { notBefore } from './service-fields';

export type SessionAction = 'provider' | 'total' | 'end';
export type SupportAction = 'end' | 'reject';

/** What a form is about: a service, with what is done with it. */
export type ServiceTask =
  | { action: SessionAction; session: IepSessionService }
  | { action: SupportAction; support: IepSupportService };

/** The limit is that of the API. */
const MAX_TOTAL = 10_000;

/** Whether the API still takes this. The IEP itself has to be open to changes too. */
export function maySend(task: ServiceTask): boolean {
  if ('session' in task) return task.action === 'total' || !task.session.hasEnded;
  return task.action === 'reject'
    ? task.support.suggestion?.status === 'Waiting'
    : !task.support.hasEnded;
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
 * What a Supervisor does with one service: another provider, another total, an end, or the rejection of a suggested one.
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
          @if (session()?.isTotalByHand) {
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
            <p class="muted note">{{ 'iep.services.noRemoving.' + iep.status | transloco }}</p>
          }
        }
        @case ('reject') {
          <app-form-field
            [label]="'iep.services.actions.reject.reason' | transloco"
            [for]="'reason-' + id"
            [hint]="'iep.actions.reasonHint' | transloco: { max }"
            [control]="form.controls.reason"
          >
            <mat-form-field>
              <textarea
                matInput
                rows="3"
                dir="auto"
                [id]="'reason-' + id"
                formControlName="reason"
              ></textarea>
            </mat-form-field>
          </app-form-field>
        }
      }
      <div class="form-actions">
        <button matButton type="button" [disabled]="store.busy()" (click)="closed.emit(null)">
          {{ 'common.cancel' | transloco }}
        </button>
        @if (action !== 'provider' || hasOthers()) {
          <button
            matButton="filled"
            type="submit"
            [class.danger]="action === 'reject'"
            [disabled]="store.busy()"
          >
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
    .danger {
      --mat-button-filled-container-color: var(--color-danger);
      --mat-button-filled-label-text-color: #fff;
    }
  `,
})
export class ServiceActionForm implements OnInit, HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly task = input.required<ServiceTask>();
  /** The care team, for another provider. */
  readonly members = input<readonly IepCareTeamMember[]>([]);
  /** With what became of another provider; null without it. */
  readonly closed = output<ProviderChanged | null>();

  protected readonly max = NOTE_MAX;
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
    reason: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(NOTE_MAX),
    }),
  });

  ngOnInit(): void {
    const { providerId, total, lastDay, reason } = this.form.controls;
    const asked = { provider: providerId, total, end: lastDay, reject: reason };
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
    const { providerId, total, lastDay, reason } = this.form.getRawValue();
    const task = this.task();
    let changed: ProviderChanged | null = null;
    this.send(
      (iep, id) => {
        switch (task.action) {
          case 'provider':
            return this.api.changeProvider(iep, id, providerId!).pipe(
              map((answer) => {
                changed = answer;
                return answer.iep;
              }),
            );
          case 'total':
            return this.api.setTotalSessions(iep, id, total);
          case 'end':
            return this.api.endService(
              iep,
              'session' in task ? 'session-services' : 'support-services',
              id,
              lastDay,
            );
          case 'reject':
            return this.api.rejectSuggestion(
              iep,
              (task as { support: IepSupportService }).support.suggestion!.id,
              reason.trim() || null,
            );
        }
      },
      () => this.closed.emit(changed),
    );
  }

  protected calculate(): void {
    this.send(
      (iep, id) => this.api.setTotalSessions(iep, id, null),
      () => this.closed.emit(null),
    );
  }

  private send(change: (iep: Iep, id: string) => Observable<Iep>, done: () => void): void {
    this.error.set(null);
    const task = this.task();
    const id = this.serviceId();
    this.store.save((iep) => change(iep, id), {
      done,
      refused: (key) => this.error.set(key),
      stillShown: (iep) => {
        const now = taskNow(task, iep);
        return iep.canEdit && !!now && maySend(now);
      },
    });
  }
}
