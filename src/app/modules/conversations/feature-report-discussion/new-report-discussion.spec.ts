import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConversationPage } from '../feature-conversation/conversation';
import { MyConversations } from '../feature-my-conversations/my-conversations';
import { buttonIn, item, pageOf, render, reportDiscussion } from '../testing';
import { NewReportDiscussion } from './new-report-discussion';

describe('the first message about a progress report', () => {
  async function setUp(writeAboutReport = vi.fn(() => of(reportDiscussion)), isGuardian = true) {
    const screen = await render(NewReportDiscussion, {
      api: { writeAboutReport },
      isGuardian,
      inputs: { reportId: 'r1' },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...screen, writeAboutReport, navigate };
  }

  it('is sent for that report, and leads to the discussion in place of the form', async () => {
    const page = await setUp();
    page.type('#report-message', '   ');
    await page.submit();
    expect(page.writeAboutReport).not.toHaveBeenCalled();
    expect(page.fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    page.type('#report-message', ' How do we go on? ');
    expect(page.fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await page.submit();
    expect(page.writeAboutReport).toHaveBeenCalledExactlyOnceWith('r1', 'How do we go on?');
    expect(page.navigate).toHaveBeenCalledWith(['/conversations', 'c1'], { replaceUrl: true });
    // Nothing is asked before the page is left.
    expect(page.fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('speaks to a guardian and to a Supervisor in their own words', async () => {
    const guardian = await setUp();
    expect(guardian.el.querySelector('h1')!.textContent).toContain(
      'conversations.report.title.guardian',
    );
    TestBed.resetTestingModule();
    const supervisor = await setUp(undefined, false);
    expect(supervisor.el.querySelector('h1')!.textContent).toContain(
      'conversations.report.title.staff',
    );
  });

  it.each(['report_not_found', 'opening_not_allowed', 'not_published', 'student_left'])(
    'says why it was refused (%s), and keeps what was typed',
    async (code) => {
      const error = { status: 409, code: `conversations.report_discussions.${code}`, title: '' };
      const page = await setUp(vi.fn(() => throwError(() => error)));
      page.type('#report-message', 'Hello');
      await page.submit();
      expect(page.el.querySelector('[role=alert]')!.textContent).toContain(
        `conversations.errors.report_discussions.${code}`,
      );
      expect(page.el.querySelector('textarea')!.value).toBe('Hello');
      expect(page.navigate).not.toHaveBeenCalled();
    },
  );
});

describe('the discussion of a progress report', () => {
  it.each([
    { isGuardian: true, href: '/my-children/s1/reports/r1' },
    { isGuardian: false, href: '/iep/reports/r1' },
  ])('leads to the report on the page of the reader: $href', async ({ isGuardian, href }) => {
    const { el } = await render(ConversationPage, {
      api: { conversation: () => of(reportDiscussion), myChildren: () => of([]) },
      isGuardian,
      inputs: { id: 'c1' },
    });
    const link = el.querySelector('.report a')!;
    expect(link.getAttribute('href')).toBe(href);
    expect(link.textContent!.replace(/\s+/g, ' ')).toBe('15/03/2026 – 15/06/2026');
  });

  it('cannot be moved to another student, only hidden', async () => {
    const { el } = await render(ConversationPage, {
      api: { conversation: () => of({ ...reportDiscussion, canActOnHistory: true }) },
      inputs: { id: 'c1' },
    });
    expect(buttonIn(el, 'conversations.history.move.action')).toBeUndefined();
    expect(buttonIn(el, 'conversations.history.hide.action')).toBeDefined();
  });

  it('has its mark in a list', async () => {
    const { el } = await render(MyConversations, {
      api: { mine: () => of(pageOf({ ...item, kind: 'ReportDiscussion' })) },
      isGuardian: true,
    });
    expect(el.querySelector('.item')!.textContent).toContain(
      'conversations.kinds.ReportDiscussion',
    );
  });
});
