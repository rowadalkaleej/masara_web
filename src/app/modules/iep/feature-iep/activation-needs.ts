import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IepStore } from '../data-access/iep.store';
import { ActivationObstacles, ActivationStanding } from './activation-standing';
import { placeLeader } from './place-list';

/** How many things stand in the way of the activation, and each of them, above the list of the sections. Empty without any. */
@Component({
  selector: 'app-activation-needs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActivationObstacles, TranslocoPipe],
  template: `
    @if (standing(); as s) {
      <section class="card" aria-labelledby="activation-needs-title">
        <h2 id="activation-needs-title">
          {{ 'iep.activation.needed' | transloco: { n: s.missing.length } }}
        </h2>
        <app-activation-obstacles [standing]="s" [hasIntro]="false" (lead)="leadTo($event)" />
      </section>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    .card {
      padding: 12px;
      border-inline-start: 4px solid var(--color-gold);
      font-size: 13px;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 14px;
      color: var(--color-primary-ink);
    }
  `,
})
export class ActivationNeeds {
  private readonly store = inject(IepStore);
  private readonly read = inject(ActivationStanding).value;
  protected readonly leadTo = placeLeader();
  protected readonly standing = computed(() => {
    const standing = this.read();
    return this.store.iep()?.canActivate && standing?.missing.length ? standing : null;
  });
}
