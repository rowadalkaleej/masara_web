import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag } from '@shared';
import { SettingSource } from '../data-access/models';

/** Where a value comes from: Default, Global or Branch (BR-CFG-005). */
@Component({
  selector: 'app-source-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tag, TranslocoPipe],
  template: `<app-tag [tone]="source() === 'default' ? 'neutral' : 'information'">{{
    'configuration.source.' + source() | transloco
  }}</app-tag>`,
})
export class SourceBadge {
  readonly source = input.required<SettingSource>();
}
