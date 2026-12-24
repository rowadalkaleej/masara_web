import { Pipe, PipeTransform, inject } from '@angular/core';
import { EffectiveSettingsService } from '@core';
import { formatAppDate } from '@shared';

/**
 * `{{ '2026-12-24' | day }}`: a date without a time, in the branch's date format and calendar. Unlike `appDate` it is not
 * moved to the branch's time zone, where a date west of UTC would show as the day before.
 */
@Pipe({ name: 'day', pure: false })
export class DayPipe implements PipeTransform {
  private readonly settings = inject(EffectiveSettingsService);

  transform(day: string): string {
    return formatAppDate(day, 'date', {
      timeZone: 'UTC',
      dateFormat: this.settings.dateFormat(),
      calendar: this.settings.calendar(),
    });
  }
}
