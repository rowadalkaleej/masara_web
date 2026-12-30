import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { of, throwError } from 'rxjs';
import { ConversationDetails } from '../data-access/models';
import { PublishedReport, ReportRequestsApi, StudentIep } from '../data-access/report-requests.api';
import { ConversationPage } from '../feature-conversation/conversation';
import { MyConversations } from '../feature-my-conversations/my-conversations';
import {
  buttonIn,
  conversation,
  intersect,
  item,
  linkedReport,
  pageOf,
  render,
  reportRequest,
  withdrawnReport,
} from '../testing';
import { isolated } from '../ui/isolated';

const words = (el: Element | null | undefined) =>
  el
    ?.textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim() ?? '';
const NAME = 'conversations.reportRequest.remove.name';

const active: StudentIep = { id: 'i2', status: 'Active', startDate: '2026-09-01' };
const completed: StudentIep = { id: 'i1', status: 'Completed', startDate: '2026-01-01' };

describe('a report request', () => {
  async function open(
    stored: ConversationDetails,
    options: {
      isGuardian?: boolean;
      ieps?: StudentIep[];
      published?: PublishedReport[];
      requests?: Partial<Record<keyof ReportRequestsApi, unknown>>;
      confirms?: boolean;
      isPhone?: boolean;
    } = {},
  ) {
    const now = { stored };
    const load = vi.fn(() => of(now.stored));
    const read = vi.fn(() => of(undefined));
    const requests = {
      ieps: vi.fn(() => of(options.ieps ?? [active])),
      publishedReports: vi.fn(() => of(options.published ?? [])),
      link: vi.fn(() => {
        now.stored = { ...now.stored, lines: [...now.stored.lines, linkedReport] };
        return of(linkedReport);
      }),
      remove: vi.fn(() => {
        now.stored = { ...now.stored, lines: [] };
        return of(undefined);
      }),
      ...options.requests,
    };
    const ask = vi.fn<ConfirmService['ask']>(async () => options.confirms ?? true);
    const screen = await render(ConversationPage, {
      api: { conversation: load, myChildren: () => of([]), read },
      isGuardian: options.isGuardian,
      userId: options.isGuardian ? 'u1' : 'u2',
      inputs: { id: 'c1' },
      providers: [
        { provide: ReportRequestsApi, useValue: requests },
        { provide: ConfirmService, useValue: { ask } },
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: options.isPhone ?? false }) },
        },
      ],
    });
    return {
      ...screen,
      now,
      load,
      read,
      requests,
      ask,
      success: vi.spyOn(TestBed.inject(NotificationService), 'success'),
      line: () => screen.el.querySelector<HTMLElement>('app-linked-report'),
      answers: () => screen.el.querySelector<HTMLElement>('app-report-request-answers'),
    };
  }
  const forSupervisor: ConversationDetails = { ...reportRequest, canClose: true };

  it('has its mark in a list', async () => {
    const { el } = await render(MyConversations, {
      api: { mine: () => of(pageOf({ ...item, kind: 'ReportRequest' })) },
      isGuardian: true,
    });
    expect(el.querySelector('.item')!.textContent).toContain('conversations.kinds.ReportRequest');
  });

  describe('for a Supervisor', () => {
    it.each([
      { name: 'the active IEP', ieps: [completed, active], href: '/iep/ieps/i2?reportRequest=c1' },
      { name: 'a completed one', ieps: [completed], href: '/iep/ieps/i1?reportRequest=c1' },
    ])('leads to a new report of $name, for this request', async ({ ieps, href }) => {
      const { answers } = await open(forSupervisor, { ieps });
      const link = buttonIn(answers()!, 'conversations.reportRequest.answer.make')!;
      expect(link.getAttribute('href')).toBe(href);
    });

    it('says when there is no IEP to make a report of', async () => {
      const { answers } = await open(forSupervisor, {
        ieps: [{ id: 'i3', status: 'Draft', startDate: null }],
      });
      expect(buttonIn(answers()!, 'conversations.reportRequest.answer.make')).toBeUndefined();
      expect(words(answers())).toContain('conversations.reportRequest.answer.nothing');
    });

    it('gets the ways to answer also in a closed request, and in no other kind', async () => {
      const closed = await open({ ...forSupervisor, status: 'Closed', canClose: false });
      expect(closed.answers()).not.toBeNull();
      TestBed.resetTestingModule();
      const question = await open({ ...conversation, canClose: true });
      expect(question.answers()).toBeNull();
      TestBed.resetTestingModule();
      const hidden = await open({ ...forSupervisor, canClose: false, canWrite: false });
      expect(hidden.answers()).toBeNull();
    });

    it('answers nothing and removes nothing while the student is suspended', async () => {
      // `canClose` is there all the same.
      const page = await open({
        ...forSupervisor,
        canClose: false,
        canWrite: false,
        isStudentSuspended: true,
        lines: [linkedReport],
      });
      expect(page.answers()).toBeNull();
      expect(buttonIn(page.line()!, NAME)).toBeUndefined();
      // The report can still be read.
      expect(page.line()!.querySelector('a')).not.toBeNull();
      expect(words(page.el)).toContain('conversations.errors.conversations.student_suspended');
    });

    it('leads from the line to the report, and takes the report out again', async () => {
      const page = await open({ ...forSupervisor, lines: [linkedReport] });
      expect(page.line()!.querySelector('a')!.getAttribute('href')).toBe('/iep/reports/r1');
      await page.press(NAME);
      expect(page.requests.remove).toHaveBeenCalledExactlyOnceWith('c1', 'r1');
      expect(page.line()).toBeNull();
      expect(page.success).toHaveBeenCalledWith('conversations.reportRequest.remove.done');
    });

    it.each([
      ['conversations.conversation.refresh', { canClose: false }],
      ['common.more', { canReadAudit: true, canActOnHistory: true }],
    ])('gives the focus to %s on a phone once the line is gone', async (button, may) => {
      const page = await open(
        { ...forSupervisor, ...may, lines: [linkedReport] },
        { isPhone: true },
      );
      buttonIn(page.line()!, NAME)!.focus();
      await page.press(NAME);
      expect(page.line()).toBeNull();
      expect(document.activeElement).toBe(buttonIn(page.el, button));
    });

    it('names the report and what happens before it takes the report out', async () => {
      const page = await open({ ...forSupervisor, lines: [linkedReport] }, { confirms: false });
      await page.press(NAME);
      const { titleKey, messageKey, params } = page.ask.mock.lastCall![0];
      expect([titleKey, messageKey]).toEqual([
        'conversations.reportRequest.remove.title',
        'conversations.reportRequest.remove.message',
      ]);
      expect(params).toEqual({ firstDay: isolated('15/03/2026'), lastDay: isolated('15/06/2026') });
      expect(page.requests.remove).not.toHaveBeenCalled();
      expect(page.line()).not.toBeNull();
    });

    it('says why a report stays, and reads the request again when somebody was faster', async () => {
      const refuse = (status: number, code: string) =>
        vi.fn(() => throwError(() => ({ status, code, title: '' })));
      const refused = await open(
        { ...forSupervisor, lines: [linkedReport] },
        {
          requests: {
            remove: refuse(403, 'conversations.report_requests.answering_not_allowed'),
          },
        },
      );
      await refused.press(NAME);
      expect(words(refused.line()!.querySelector('[role=alert]'))).toBe(
        'conversations.errors.report_requests.answering_not_allowed',
      );
      TestBed.resetTestingModule();

      const gone = await open(
        { ...forSupervisor, lines: [linkedReport] },
        { requests: { remove: refuse(404, 'conversations.report_requests.link_not_found') } },
      );
      gone.now.stored = forSupervisor;
      await gone.press(NAME);
      expect(gone.line()).toBeNull();
    });

    it('still opens a withdrawn report, whose line says so', async () => {
      const { line } = await open({ ...forSupervisor, lines: [withdrawnReport] });
      expect(line()!.querySelector('a')!.getAttribute('href')).toBe('/iep/reports/r1');
      expect(words(line())).toContain('conversations.reportRequest.withdrawn.staff');
      expect(buttonIn(line()!, NAME)).toBeDefined();
    });
  });

  describe('for a guardian', () => {
    it('leads from the line to the letter, and has nothing to answer with', async () => {
      const page = await open({ ...reportRequest, lines: [linkedReport] }, { isGuardian: true });
      expect(words(page.el.querySelector('app-conversation-line'))).toContain(
        'conversations.reportRequest.lines.ReportLinked',
      );
      expect(page.line()!.querySelector('a')!.getAttribute('href')).toBe(
        '/my-children/s1/reports/r1',
      );
      expect(buttonIn(page.line()!, NAME)).toBeUndefined();
      expect(page.answers()).toBeNull();
      expect(page.requests.ieps).not.toHaveBeenCalled();
    });

    it('does not open a withdrawn report, whose line says so', async () => {
      const page = await open({ ...reportRequest, lines: [withdrawnReport] }, { isGuardian: true });
      expect(page.line()!.querySelector('a')).toBeNull();
      expect(words(page.line())).toContain('conversations.reportRequest.withdrawn.guardian');
      // The conversation goes on.
      expect(page.el.querySelector('#reply')).not.toBeNull();
    });

    it.each([
      { name: 'without a message', messages: [] },
      { name: 'with one', messages: conversation.messages.slice(0, 1) },
    ])(
      'is shown a report that is linked meanwhile, and the API is told that they saw it ($name)',
      async ({ messages }) => {
        const page = await open({ ...reportRequest, messages }, { isGuardian: true });
        if (messages.length) intersect(page.el.querySelector('.messages > li')!, 1);
        await page.settle();
        expect(page.read).toHaveBeenCalledTimes(1);

        vi.useFakeTimers();
        page.now.stored = { ...page.now.stored, lines: [linkedReport] };
        const at = linkedReport.at;
        page.live.send({
          name: 'reportsChanged',
          data: { conversationId: 'c1', lastMessageAt: at },
        });
        await vi.advanceTimersByTimeAsync(300);
        page.fixture.detectChanges();
        vi.useRealTimers();
        await page.settle();
        expect(page.line()).not.toBeNull();
        expect(page.read).toHaveBeenCalledTimes(2);
      },
    );
  });

  it('is moved to another student only while no report is in it', async () => {
    const move = 'conversations.history.move.action';
    const without = await open({ ...forSupervisor, canActOnHistory: true });
    expect(buttonIn(without.el, move)).toBeDefined();
    TestBed.resetTestingModule();
    const withOne = await open({ ...forSupervisor, canActOnHistory: true, lines: [linkedReport] });
    expect(buttonIn(withOne.el, move)).toBeUndefined();
  });
});
