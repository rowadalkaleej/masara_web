import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EffectiveSettingsService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { conversationTitles } from './conversation-title';

describe('conversationTitles', () => {
  it.each([
    {
      kind: 'ReportDiscussion' as const,
      title: 'تقرير التقدّم · Progress report · 2026-10-01 – 2026-12-28',
      key: 'conversations.report.discussion',
      days: { firstDay: '\u206801/10/2026\u2069', lastDay: '\u206828/12/2026\u2069' },
    },
    {
      kind: 'ReportRequest' as const,
      title: 'طلب تقرير · Report request · 2026-12-28',
      key: 'conversations.reportRequest.title',
      days: { day: '\u206828/12/2026\u2069' },
    },
  ])('gives a $kind its days as the school writes them', ({ kind, title, key, days }) => {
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

    titleOf({ kind, title });

    expect(translate).toHaveBeenCalledWith(key, days);
  });
});
