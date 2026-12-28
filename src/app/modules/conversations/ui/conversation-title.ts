import { Pipe, PipeTransform, inject } from '@angular/core';
import { EffectiveSettingsService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { formatAppDate } from '@shared';
import { ConversationItem } from '../data-access/models';
import { isolated } from './isolated';

/** The first and last day at the end of the title that the API gives the discussion of a progress report. */
const PERIOD = /(\d{4}-\d{2}-\d{2}) – (\d{4}-\d{2}-\d{2})$/;

/**
 * The title of a conversation for its reader. The API gives the discussion of a progress report one title in both languages, so it is
 * written here in the language of the page. Every other title is somebody's own words. Call it in an injection context.
 */
export function conversationTitles(): (c: Pick<ConversationItem, 'kind' | 'title'>) => string {
  const transloco = inject(TranslocoService);
  const settings = inject(EffectiveSettingsService);
  return ({ kind, title }) => {
    const days = kind === 'ReportDiscussion' ? PERIOD.exec(title) : null;
    if (!days) return title;
    const [firstDay, lastDay] = days.slice(1).map((day) =>
      isolated(
        formatAppDate(day, 'date', {
          timeZone: settings.timeZone(),
          dateFormat: settings.dateFormat(),
          calendar: settings.calendar(),
        }),
      ),
    );
    return transloco.translate('conversations.report.discussion', { firstDay, lastDay });
  };
}

/** `{{ c | conversationTitle }}` */
@Pipe({ name: 'conversationTitle', pure: false })
export class ConversationTitlePipe implements PipeTransform {
  private readonly titleOf = conversationTitles();
  transform(c: Pick<ConversationItem, 'kind' | 'title'>): string {
    return this.titleOf(c);
  }
}
