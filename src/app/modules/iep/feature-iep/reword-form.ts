import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, WaitsDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepObjective } from '../data-access/models';
import { objectiveOf } from '../ui/free-points';
import { WordingFields, fillWording, wordingForm, wordingOf } from './wording-fields';

/** Changes the wording of a Pending objective. One that was rejected is sent to the Supervisors again by it. */
@Component({
  selector: 'app-reword-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, WordingFields, MatButton, WaitsDirective],
  template: `
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (isRejected()) {
      <p class="muted">{{ 'iep.ownText.sendAgainHint' | transloco }}</p>
    }
    <form (submit)="$event.preventDefault(); save()" novalidate>
      <app-wording-fields [form]="form" [idSuffix]="objective().id" [showsMissing]="sent()" />
      <div class="form-actions">
        <button matButton type="button" [appWaits]="store.busy()" (click)="closed.emit()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="store.busy()">
          {{ (isRejected() ? 'iep.ownText.sendAgain' : 'common.save') | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class RewordForm implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  readonly closed = output<void>();

  protected readonly form = wordingForm();
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal(false);

  constructor() {
    effect(() => {
      const objective = this.objective();
      untracked(() => fillWording(this.form, objective));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected isRejected(): boolean {
    return this.objective().ownText?.state === 'Rejected';
  }

  protected save(): void {
    this.sent.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    // What was wrong can be another value, so a rejected one is sent again with the same wording too.
    if (!this.form.dirty && !this.isRejected()) {
      this.closed.emit();
      return;
    }
    this.error.set(null);
    const { id } = this.objective();
    this.store.save((iep) => this.api.changeWording(iep, id, wordingOf(this.form)), {
      done: () => this.closed.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!objectiveOf(iep, id)?.canEditWording,
    });
  }
}
