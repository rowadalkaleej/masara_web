import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { IepCareTeamMember, IepPerson } from '../data-access/models';

/**
 * Beside the name of who has something to do on the IEP: that they left the care team, or are on it without access, as after the
 * student moved to another branch. They keep it until it is given to somebody else. On an IEP
 * that ended, and on paper, nobody is asked for anything, so there is no mark.
 */
@Component({
  selector: 'app-access-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `
    @if (key(); as k) {
      <app-tag tone="warning">{{ k | transloco }}</app-tag>
    }
  `,
})
export class AccessMark {
  private readonly store = inject(IepStore);

  readonly person = input.required<IepPerson>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  protected readonly key = computed(() => {
    if (!this.store.asksForWork()) return null;
    const member = this.members().find((m) => m.user.id === this.person().id);
    if (!member) return 'iep.objectives.leftTeam';
    return member.hasAccess ? null : 'iep.careTeam.noAccess';
  });
}
