import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type TagTone = 'success' | 'neutral' | 'danger' | 'primary' | 'warning' | 'gold';

/** A small solid label for states the status badge does not cover (Planned, Closed, Needs review…). */
@Component({
  selector: 'app-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'tag tag-' + tone()"><ng-content /></span>`,
  styles: `
    .tag {
      display: inline-flex;
      align-items: center;
      block-size: 24px;
      padding-inline: 10px;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
      color: #fff;
    }
    .tag-success {
      background: var(--color-success);
    }
    .tag-neutral {
      background: #6b7785;
    }
    .tag-danger {
      background: var(--color-danger);
    }
    .tag-primary {
      background: var(--color-primary);
    }
    .tag-warning,
    .tag-gold {
      background: var(--color-gold);
      color: var(--color-primary-ink);
    }
  `,
})
export class Tag {
  readonly tone = input<TagTone>('neutral');
}
