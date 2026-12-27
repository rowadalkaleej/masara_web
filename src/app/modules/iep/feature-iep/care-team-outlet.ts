import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewContainerRef,
  afterNextRender,
  inject,
  input,
  inputBinding,
  output,
  outputBinding,
  signal,
  viewChild,
} from '@angular/core';
import { ApiError } from '@core';
import { loadCareTeamCard } from '@modules/diagnosis';
import { LoadFailed } from '@shared';

/** The care team card of the Diagnosis module, once its code has loaded. Its API answers who may change the team. */
@Component({
  selector: 'app-care-team-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadFailed],
  template: `
    @if (failed()) {
      <app-load-failed (retry)="load()" />
    }
    <ng-container #place />
  `,
})
export class CareTeamOutlet {
  private readonly destroyRef = inject(DestroyRef);

  readonly studentId = input.required<string>();
  /** The team is read again when this changes. */
  readonly readAgainOn = input<unknown>();
  /** Someone was added or removed. */
  readonly changed = output<void>();
  /** The API refused because the card is out of date. */
  readonly outdated = output<ApiError>();

  protected readonly failed = signal(false);
  private readonly place = viewChild.required('place', { read: ViewContainerRef });

  constructor() {
    afterNextRender(() => void this.load());
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const card = await loadCareTeamCard();
      if (this.destroyRef.destroyed) return;
      this.place().createComponent(card, {
        bindings: [
          inputBinding('studentId', this.studentId),
          inputBinding('readAgainOn', this.readAgainOn),
          outputBinding('changed', () => this.changed.emit()),
          outputBinding<ApiError>('outdated', (error) => this.outdated.emit(error)),
        ],
      });
    } catch {
      this.failed.set(true);
    }
  }
}
