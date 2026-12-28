import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { PublishedReport, ReportRequestsApi } from '../data-access/report-requests.api';
import { linkedReport, render } from '../testing';
import { LinkReportDialog } from './link-report-dialog';

const published: PublishedReport = {
  id: 'r1',
  kind: 'OnDemand',
  term: null,
  status: 'Published',
  firstDay: '2026-03-15',
  lastDay: '2026-06-15',
};
const term = { name: { ar: 'الفصل الأول', en: 'First term' } };
const list: PublishedReport[] = [
  published,
  { ...published, id: 'r2', kind: 'Term', term },
  { ...published, id: 'r3', kind: 'Final' },
];

describe('linking a published report to a request', () => {
  async function open(over: Partial<Record<keyof ReportRequestsApi, unknown>> = {}) {
    const api = {
      publishedReports: vi.fn(() => of(list)),
      link: vi.fn<(...args: unknown[]) => unknown>(() => of(linkedReport)),
      ...over,
    };
    const close = vi.fn();
    const screen = await render(LinkReportDialog, {
      api: {},
      translations: {
        conversations: {
          reportRequest: {
            reports: {
              OnDemand: 'Report {{from}} {{to}}',
              Term: 'Term report {{term}}',
              Final: 'Final report',
            },
          },
        },
      },
      providers: [
        { provide: ReportRequestsApi, useValue: api },
        { provide: MatDialogRef, useValue: { close, disableClose: false } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { conversationId: 'c1', studentId: 's1', linkedIds: ['r3'] },
        },
      ],
    });
    const choices = async () => {
      screen.el.querySelector<HTMLElement>('mat-select')!.click();
      await screen.settle();
      return [...document.querySelectorAll<HTMLElement>('mat-option')];
    };
    return { ...screen, api, close, choices };
  }
  const plain = (el: Element) => el.textContent!.replace(/[\u2066-\u2069]/g, '').trim();

  it('offers the published reports that are not in the request, by their kind and period', async () => {
    const page = await open();
    expect(page.api.publishedReports).toHaveBeenCalledWith('s1');
    expect((await page.choices()).map(plain)).toEqual([
      'Report 15/03/2026 15/06/2026',
      'Term report First term',
    ]);
  });

  it('links the chosen one, and none without a choice', async () => {
    const page = await open();
    await page.submit();
    expect(page.api.link).not.toHaveBeenCalled();
    (await page.choices())[1].click();
    await page.settle();
    await page.submit();
    expect(page.api.link).toHaveBeenCalledExactlyOnceWith('c1', 'r2');
    expect(page.close).toHaveBeenCalledExactlyOnceWith('linked');
  });

  it.each([
    [409, 'already_linked'],
    [409, 'report_withdrawn'],
    [404, 'report_not_found'],
  ])('says why it was refused (%i %s), and reads the reports again', async (status, code) => {
    const error = { status, code: `conversations.report_requests.${code}`, title: '' };
    const page = await open({ link: vi.fn(() => throwError(() => error)) });
    (await page.choices())[0].click();
    await page.settle();
    await page.submit();
    expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
      `conversations.errors.report_requests.${code}`,
    );
    expect(page.api.publishedReports).toHaveBeenCalledTimes(2);
    expect(page.close).not.toHaveBeenCalled();
  });

  it('closes when the conversation is gone', async () => {
    const error = { status: 404, code: 'conversations.conversations.not_found', title: '' };
    const page = await open({ link: vi.fn(() => throwError(() => error)) });
    (await page.choices())[0].click();
    await page.settle();
    await page.submit();
    expect(page.close).toHaveBeenCalledExactlyOnceWith('outdated');
  });

  afterEach(() => TestBed.resetTestingModule());
});
