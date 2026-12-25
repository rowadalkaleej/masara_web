import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { EducationalDiagnosis } from '../data-access/models';
import { GuardianVisibility } from '../feature-guardian-visibility/guardian-visibility';

/**
 * What the guardian sees of an educational diagnosis: nothing before it is approved, and nothing at all while it is
 * hidden. A Supervisor can hide it before the approval, so that it is held back from the first moment.
 */
@Component({
  selector: 'app-guardian-view-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, GuardianVisibility],
  template: `
    @let d = diagnosis();
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.visibility.title' | transloco }}</h2>
      <p>{{ 'diagnosis.visibility.diagnosis.' + text() | transloco }}</p>
      <app-guardian-visibility
        kind="diagnosis"
        [partId]="d.id"
        [name]="'diagnosis.educational.title' | transloco"
        [isHidden]="d.isHiddenFromGuardian"
        [canHide]="d.canHide && d.state !== 'Cancelled'"
        [isWithinSight]="d.state === 'Approved'"
        (changed)="changed.emit($event)"
        (outdated)="outdated.emit($event)"
      />
    </section>
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
  `,
})
export class GuardianViewCard {
  readonly diagnosis = input.required<EducationalDiagnosis>();
  /** Whether the diagnosis is hidden now. */
  readonly changed = output<boolean>();
  /** The page has to load the diagnosis again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly text = computed(() => {
    const { state, isHiddenFromGuardian } = this.diagnosis();
    if (state === 'Cancelled') return 'never';
    if (state === 'Approved') return isHiddenFromGuardian ? 'hidden' : 'seen';
    return isHiddenFromGuardian ? 'notEvenApproved' : 'fromApproval';
  });
}
