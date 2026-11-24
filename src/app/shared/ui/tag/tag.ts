import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type TagTone = 'success' | 'neutral' | 'danger' | 'primary' | 'warning' | 'gold';

/** A small pill for states the status badge does not cover (Planned, Closed, Needs review…). */
@Component({
  selector: 'app-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'tag tag-' + tone()"><ng-content /></span>`,
  styles: `
    .tag {
      display: inline-flex;
      align-items: center;
      block-size: 22px;
      padding-inline: 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .tag-success {
      background: var(--color-success-soft);
      color: var(--color-success);
    }
    .tag-neutral {
      background: var(--color-neutral-soft);
      color: var(--color-neutral);
    }
    .tag-danger {
      background: var(--color-danger-soft);
      color: var(--color-danger);
    }
    .tag-primary {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
    }
    .tag-warning,
    .tag-gold {
      background: var(--color-warning-soft, #fff4d6);
      color: var(--color-warning, #8a5a00);
    }
  `,
})
export class Tag {
  readonly tone = input<TagTone>('neutral');
}
