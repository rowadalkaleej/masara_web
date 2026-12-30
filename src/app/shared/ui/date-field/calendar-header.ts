import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCalendarHeader } from '@angular/material/datepicker';
import { MatIcon } from '@angular/material/icon';

/**
 * The month of the calendar with the buttons beside it. Material's own names the button that shows the month only by what it does, so
 * somebody who tells the computer to click "March 2026" does not reach it. Here the name starts with the text on the button.
 */
@Component({
  selector: 'app-calendar-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatIconButton],
  template: `
    <button
      matButton
      type="button"
      [attr.aria-label]="periodButtonText + ' – ' + periodButtonLabel"
      (click)="currentPeriodClicked()"
    >
      {{ periodButtonText }}
      <mat-icon
        iconPositionEnd
        [svgIcon]="calendar.currentView === 'month' ? 'arrow_drop_down' : 'arrow_drop_up'"
      />
    </button>
    <span class="cdk-visually-hidden" aria-live="polite">{{ periodButtonDescription }}</span>
    <span class="space"></span>
    <button
      matIconButton
      type="button"
      disabledInteractive
      [disabled]="!previousEnabled()"
      [attr.aria-label]="prevButtonLabel"
      [title]="prevButtonLabel"
      (click)="previousClicked()"
    >
      <mat-icon class="arrow" svgIcon="chevron_left" />
    </button>
    <button
      matIconButton
      type="button"
      disabledInteractive
      [disabled]="!nextEnabled()"
      [attr.aria-label]="nextButtonLabel"
      [title]="nextButtonLabel"
      (click)="nextClicked()"
    >
      <mat-icon class="arrow" svgIcon="chevron_right" />
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      padding: 8px 8px 0;
    }
    .space {
      flex: 1;
    }
    .arrow:dir(rtl) {
      transform: scaleX(-1);
    }
  `,
})
export class CalendarHeader extends MatCalendarHeader<string> {}
