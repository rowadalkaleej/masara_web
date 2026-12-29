import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '../tag/tag';

export type Status = 'active' | 'inactive' | 'failed' | 'current';

const TONES: Record<Status, TagTone> = {
  active: 'success',
  inactive: 'neutral',
  failed: 'problem',
  current: 'information',
};

/** Whether something is in use. */
@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{ 'status.' + status() | transloco }}</app-tag>`,
})
export class StatusBadge {
  readonly status = input.required<Status>();
  protected readonly tone = computed(() => TONES[this.status()]);
}
