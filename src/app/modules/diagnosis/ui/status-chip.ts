import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, TagTone } from '@shared';

const TONES: Record<string, TagTone> = { Draft: 'gold', Active: 'success', Inactive: 'neutral' };

/** Draft / Active / Inactive as a coloured tag (D5, O8). */
@Component({
  selector: 'app-dx-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="tone()">{{ 'diagnosis.statuses.' + status() | transloco }}</app-tag>`,
})
export class DxStatusChip {
  readonly status = input.required<string>();
  protected readonly tone = computed(() => TONES[this.status()] ?? 'neutral');
}
