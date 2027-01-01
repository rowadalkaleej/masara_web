import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCalendarHeader } from '@angular/material/datepicker';
import { MatIcon } from '@angular/material/icon';
import { WaitsDirective } from '../../directives/waits.directive';

/**
 * The month of the calendar with the buttons beside it. Material's own names the button that shows the month only by what it does, so
 * somebody who tells the computer to click "March 2026" does not reach it. Here the name starts with the text on the button.
 */
@Component({
  selector: 'app-calendar-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatIconButton, WaitsDirective],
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
      [appWaits]="false"
      [notNow]="!previousEnabled() && 'calendar.nothingEarlier'"
      [attr.aria-label]="prevButtonLabel"
      [attr.title]="previousEnabled() ? prevButtonLabel : null"
      (click)="previousClicked()"
    >
      <mat-icon class="arrow" svgIcon="chevron_left" />
    </button>
    <button
      matIconButton
      type="button"
      [appWaits]="false"
      [notNow]="!nextEnabled() && 'calendar.nothingLater'"
      [attr.aria-label]="nextButtonLabel"
      [attr.title]="nextEnabled() ? nextButtonLabel : null"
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
