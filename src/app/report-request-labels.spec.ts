import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReportRequestsApi } from '@modules/conversations/data-access/report-requests.api';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { ConversationAudit } from '@modules/conversations/feature-audit/conversation-audit';
import { AskForReport } from '@modules/conversations/feature-report-request/ask-for-report';
import { LinkReportDialog } from '@modules/conversations/feature-report-request/link-report-dialog';
import {
  linkedReport,
  removedReportEntry,
  render,
  reportRequest,
  withdrawnReport,
} from '@modules/conversations/testing';
import { words } from '@modules/iep/testing/words';
import { ConfirmService } from '@shared';
import { of, throwError } from 'rxjs';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import ar from '../../public/i18n/conversations/ar.json';
import en from '../../public/i18n/conversations/en.json';

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(conversations|common|validation|errors)\.\w|[{}]|undefined|null/;

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe.each([
  {
    language: 'ar' as const,
    translations: { ...arRoot, conversations: ar },
    title: 'طلب تقرير، 20/12/2026',
    line: 'تم الرد بتقرير تقدم بواسطة سارة خالد',
    report: 'تقرير التقدم، من 15/03/2026 إلى 15/06/2026',
    withdrawn: { guardian: 'سحبت المدرسة هذا التقرير', staff: 'سُحب هذا التقرير' },
    suspended: 'الطالب موقوف',
    ask: 'ملاحظة (اختياري)',
    answers: ['إعداد تقرير', 'ربط تقرير منشور'],
    removed: 'إزالة تقرير التقدم من 15/03/2026 إلى 15/06/2026 من المحادثة',
  },
  {
    language: 'en' as const,
    translations: { ...enRoot, conversations: en },
    title: 'Report request, 20/12/2026',
    line: 'Sara Khaled answered with a progress report',
    report: 'Progress report, 15/03/2026 to 15/06/2026',
    withdrawn: { guardian: 'The school withdrew', staff: 'This report was withdrawn' },
    suspended: 'The student is suspended',
    ask: 'Note (optional)',
    answers: ['Make a report', 'Link a published report'],
    removed: 'Progress report from 15/03/2026 to 15/06/2026 removed from the conversation',
  },
])(
  'a report request in the real translations ($language)',
  ({ title, line, report, withdrawn, suspended, ask, answers, removed, ...given }) => {
    afterEach(() => localStorage.removeItem('masara.lang'));

    it.each([true, false])('is read in one language (guardian: %s)', async (isGuardian) => {
      const { el } = await render(ConversationPage, {
        ...given,
        isGuardian,
        inputs: { id: 'c1' },
        api: {
          myChildren: () => of([]),
          conversation: () =>
            of({
              ...reportRequest,
              ...(!isGuardian && { canClose: true }),
              lines: [linkedReport, { ...withdrawnReport, id: 'k2-linked' }],
            }),
        },
        providers: [
          {
            provide: ReportRequestsApi,
            useValue: { ieps: () => of([{ id: 'i1', status: 'Active', startDate: '2026-01-01' }]) },
          },
        ],
      });
      expect(words(el)).not.toMatch(RAW);
      expect(words(el.querySelector('h1'))).toContain(title);
      const [first, second] = [...el.querySelectorAll('app-conversation-line')].map(words);
      expect(first).toContain(line);
      expect(first).toContain(report);
      expect(second).toContain(withdrawn[isGuardian ? 'guardian' : 'staff']);
      const actions = [...el.querySelectorAll('app-report-request-answers :is(a, button)')].map(
        words,
      );
      expect(actions).toEqual(isGuardian ? [] : answers);
    });

    it('names the report that was removed in the audit', async () => {
      const { el } = await render(ConversationAudit, {
        ...given,
        inputs: { id: 'c1' },
        api: { audit: () => of([removedReportEntry]) },
      });
      expect(words(el)).not.toMatch(RAW);
      expect(words(el.querySelectorAll('tbody td')[2])).toBe(removed);
    });

    it('says why nothing is linked or removed once the student is suspended', async () => {
      const code = 'conversations.conversations.student_suspended';
      const refuse = () => throwError(() => ({ status: 409, code, title: '' }));
      const page = await render(ConversationPage, {
        ...given,
        inputs: { id: 'c1' },
        api: {
          conversation: () => of({ ...reportRequest, canClose: true, lines: [linkedReport] }),
        },
        providers: [
          { provide: ReportRequestsApi, useValue: { ieps: () => of([]), remove: refuse } },
          { provide: ConfirmService, useValue: { ask: async () => true } },
        ],
      });
      page.el.querySelector<HTMLElement>('.remove-report')!.click();
      await page.settle();
      expect(words(page.el.querySelector('app-linked-report [role=alert]'))).toContain(suspended);
      TestBed.resetTestingModule();

      const published = { ...linkedReport.report, id: 'r1', kind: 'OnDemand', term: null };
      const dialog = await render(LinkReportDialog, {
        ...given,
        api: {},
        providers: [
          { provide: MatDialogRef, useValue: { close: vi.fn() } },
          {
            provide: MAT_DIALOG_DATA,
            useValue: { conversationId: 'c1', studentId: 's1', linkedIds: [] },
          },
          {
            provide: ReportRequestsApi,
            useValue: { publishedReports: () => of([published]), link: refuse },
          },
        ],
      });
      dialog.el.querySelector<HTMLElement>('mat-select')!.click();
      await dialog.settle();
      document.querySelector<HTMLElement>('mat-option')!.click();
      await dialog.settle();
      await dialog.submit();
      expect(words(dialog.el.querySelector('[role=alert]'))).toContain(suspended);
    });

    it('is asked for in one language', async () => {
      const { el } = await render(AskForReport, {
        ...given,
        api: {},
        isGuardian: true,
        providers: [
          { provide: MatDialogRef, useValue: { close: vi.fn() } },
          { provide: MAT_DIALOG_DATA, useValue: 's1' },
          { provide: ReportRequestsApi, useValue: {} },
        ],
      });
      expect(words(el)).not.toMatch(RAW);
      expect(words(el.querySelector('label'))).toContain(ask);
    });
  },
);
