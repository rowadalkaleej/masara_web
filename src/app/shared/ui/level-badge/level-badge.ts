import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export type ScopeLevel = 'platform' | 'company' | 'branch';

/** Organizational level tag for roles and assignments: Platform (purple), Company (navy), Branch (amber). */
@Component({
  selector: 'app-level-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `<span [class]="'lvl lvl-' + level()">{{ 'level.' + level() | transloco }}</span>`,
  styles: `
    .lvl {
      display: inline-flex;
      align-items: center;
      block-size: 24px;
      padding-inline: 8px;
      border-radius: var(--radius-sm);
      font-size: 12px;
      font-weight: 600;
    }
    .lvl-platform {
      background: #efe8fb;
      color: #58379f;
    }
    .lvl-company {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
    .lvl-branch {
      background: var(--color-warning-soft);
      color: #874005;
    }
  `,
})
export class LevelBadge {
  readonly level = input.required<ScopeLevel>();
}
