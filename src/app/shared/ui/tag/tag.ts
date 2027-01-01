import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type TagTone = 'neutral' | 'information' | 'success' | 'waiting' | 'problem';

/**
 * The one small label of the app. The other badges have their own words and draw them with it. Its tone says what kind of thing
 * it is: `waiting` (gold) only for what waits for somebody to act, `problem` (red) for what failed, was refused or stops.
 */
@Component({
  selector: 'app-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The inner one keeps a name and the words beside it in one line of text, with the space between them.
  template: `<span [class]="'tag tag-' + tone()"
    ><span><ng-content /></span
  ></span>`,
  styles: `
    .tag {
      display: inline-flex;
      align-items: center;
      block-size: 24px;
      padding-inline: 8px;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
      color: #fff;
    }
    .tag-neutral {
      background: #6b7785;
    }
    .tag-information {
      background: var(--color-primary);
    }
    .tag-success {
      background: var(--color-success);
    }
    .tag-waiting {
      background: var(--color-gold);
      color: var(--color-primary-ink);
    }
    .tag-problem {
      background: var(--color-danger);
    }
    /* Paper often has no backgrounds, and white text would be gone with them. */
    @media print {
      .tag {
        border: 1px solid #000;
        background: none;
        color: #000;
      }
    }
  `,
})
export class Tag {
  readonly tone = input<TagTone>('neutral');
}
