import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SettingSource } from '../data-access/models';

/** Where a value comes from: Default, Global, Company or Branch (BR-CFG-005). */
@Component({
  selector: 'app-source-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `<span [class]="'src src-' + source()">{{
    'configuration.source.' + source() | transloco
  }}</span>`,
  styles: `
    .src {
      display: inline-flex;
      align-items: center;
      block-size: 22px;
      padding-inline: 8px;
      border-radius: var(--radius-sm);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .src-default {
      background: var(--color-surface-muted, #eef0f4);
      color: var(--color-text-muted);
    }
    .src-global {
      background: #efe8fb;
      color: #58379f;
    }
    .src-company {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
    .src-branch {
      background: var(--color-warning-soft);
      color: #874005;
    }
  `,
})
export class SourceBadge {
  readonly source = input.required<SettingSource>();
}
