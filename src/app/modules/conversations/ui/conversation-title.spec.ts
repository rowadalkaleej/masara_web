import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EffectiveSettingsService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { conversationTitles } from './conversation-title';

describe('conversationTitles', () => {
  it('gives the discussion of a report its days as the school writes them', () => {
    const translate = vi.fn((key: string, params: object) => `${key} ${JSON.stringify(params)}`);
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslocoService, useValue: { translate } },
        {
          provide: EffectiveSettingsService,
          useValue: {
            timeZone: signal('Asia/Riyadh'),
            dateFormat: signal('dd/MM/yyyy'),
            calendar: signal('gregorian'),
          },
        },
      ],
    });
    const titleOf = TestBed.runInInjectionContext(conversationTitles);

    titleOf({
      kind: 'ReportDiscussion',
      title: 'تقرير التقدّم · Progress report · 2026-10-01 – 2026-12-28',
    });

    expect(translate).toHaveBeenCalledWith('conversations.report.discussion', {
      firstDay: '\u206801/10/2026\u2069',
      lastDay: '\u206828/12/2026\u2069',
    });
  });
});
