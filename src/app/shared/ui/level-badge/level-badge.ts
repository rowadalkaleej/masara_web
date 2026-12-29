import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '../tag/tag';

export type ScopeLevel = 'platform' | 'branch';

/** The level of a role or an assignment: the whole organization, or a branch. */
@Component({
  selector: 'app-level-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="level() === 'platform' ? 'information' : 'neutral'">{{
    'level.' + level() | transloco
  }}</app-tag>`,
})
export class LevelBadge {
  readonly level = input.required<ScopeLevel>();
}
