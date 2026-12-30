import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { ConversationDetails } from '../data-access/models';
import {
  conversation,
  fileOf,
  openedFromAnotherPage,
  otherStudent,
  pageOf,
  pagesAbove,
  render,
  student,
} from '../testing';
import { NewConversation } from './new-conversation';

describe('NewConversation', () => {
  async function setUp(
    options: {
      start?: ReturnType<typeof vi.fn>;
      studentToWriteAbout?: ReturnType<typeof vi.fn>;
      studentId?: string | null;
      students?: ReturnType<typeof vi.fn>;
    } = {},
  ) {
    const start = options.start ?? vi.fn(() => of(conversation));
    const studentToWriteAbout = options.studentToWriteAbout ?? vi.fn(() => of(student));
    const screen = await render(NewConversation, {
      api: { start, studentToWriteAbout, students: options.students },
      inputs: options.studentId === null ? {} : { studentId: options.studentId ?? 's1' },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...screen, start, studentToWriteAbout, navigate };
  }
  const refusal = (status: number, code: string) => throwError(() => ({ status, code }));
  const alerts = (el: HTMLElement) =>
    [...el.querySelectorAll('[role="alert"]')].map((a) => a.textContent!.trim());

  it('draws grey fields until the API says that the guardians can be written to', async () => {
    const { el } = await setUp({ studentToWriteAbout: vi.fn(() => NEVER) });
    expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('stands under the branch inbox', async () => {
    const { el } = await setUp();
    expect(pagesAbove(el)).toEqual([['nav.branchInbox', '/conversations/inbox']]);
  });

  it('sends a title, a message and files about the student it was opened for, and opens the conversation', async () => {
    const { el, fixture, type, pick, submit, start, studentToWriteAbout, navigate } = await setUp();
    expect(studentToWriteAbout).toHaveBeenCalledExactlyOnceWith('s1');
    expect(el.querySelector('.student')!.textContent).toContain('Layan Ahmed');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    type('#conversation-title', ' Visit ');
    type('#conversation-message', ' Can you come on Sunday? ');
    const photo = fileOf('plan.png', 'image/png');
    await pick(photo);
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await submit();

    expect(start).toHaveBeenCalledExactlyOnceWith(
      { studentId: 's1', title: 'Visit', message: 'Can you come on Sunday?' },
      [photo],
    );
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/conversations', 'c1'], { replaceUrl: true });
  });

  it('needs a title, and a message or a file', async () => {
    const { el, type, pick, submit, start } = await setUp();
    type('#conversation-title', '  ');
    await submit();
    expect(alerts(el)).toEqual(['validation.required', 'validation.required']);
    expect(start).not.toHaveBeenCalled();

    type('#conversation-title', 'Visit');
    await pick(fileOf('plan.png', 'image/png'));
    await submit();
    expect(start).toHaveBeenCalledOnce();
  });

  it.each(['type', 'pick'] as const)('asks before a page with a %s is left', async (how) => {
    const { fixture, type, pick } = await setUp();
    if (how === 'type') type('#conversation-message', 'Hello');
    else await pick(fileOf('plan.png', 'image/png'));
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it.each([
    [409, 'conversations.questions.no_guardian', 'conversations.errors.questions.no_guardian'],
    [409, 'conversations.questions.portal_closed', 'conversations.errors.questions.portal_closed'],
    [409, 'conversations.questions.student_left', 'conversations.errors.questions.student_left'],
    [
      403,
      'conversations.questions.starting_not_allowed',
      'conversations.errors.questions.starting_not_allowed',
    ],
    [
      404,
      'conversations.questions.student_not_found',
      'conversations.errors.activity_requests.student_not_found',
    ],
    [409, 'conversations.conversations.student_suspended', 'conversations.start.studentSuspended'],
  ])(
    'says why nobody can be written to, before anything is written: %i %s',
    async (status, code, text) => {
      const { el } = await setUp({ studentToWriteAbout: vi.fn(() => refusal(status, code)) });
      expect(alerts(el)).toEqual([text]);
      expect(el.querySelector('form')).toBeNull();
    },
  );

  it('keeps what was written when the API refuses it meanwhile', async () => {
    const { el, type, submit, navigate } = await setUp({
      start: vi.fn(() => refusal(409, 'conversations.questions.portal_closed')),
    });
    type('#conversation-title', 'Visit');
    type('#conversation-message', 'Hello');
    await submit();
    expect(alerts(el)).toEqual(['conversations.errors.questions.portal_closed']);
    expect(el.querySelector<HTMLTextAreaElement>('#conversation-message')!.value).toBe('Hello');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens nothing when the Supervisor has left the page while it was being sent', async () => {
    const sent = new Subject<ConversationDetails>();
    const { fixture, type, submit, navigate } = await setUp({ start: vi.fn(() => sent) });
    type('#conversation-title', 'Visit');
    type('#conversation-message', 'Hello');
    await submit();
    fixture.destroy();
    expect(sent.observed).toBe(true);
    sent.next(conversation);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leads back to where it was opened from, and to the inbox when it was the first page', async () => {
    const { press, navigate } = await setUp();
    const back = vi.spyOn(TestBed.inject(Location), 'back');
    await press('common.cancel');
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/conversations/inbox']);
    expect(back).not.toHaveBeenCalled();

    openedFromAnotherPage();
    await press('common.cancel');
    expect(back).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('searches a student of the branch when it is opened without one, and keeps the text for another', async () => {
    const found = [student, otherStudent].map((s, i) => ({ ...s, studentNumber: `RA-${i}` }));
    const students = vi.fn(() => of(pageOf(...found)));
    const { el, type, settle, studentToWriteAbout } = await setUp({ studentId: null, students });
    expect(studentToWriteAbout).not.toHaveBeenCalled();
    expect(el.querySelector('form')).toBeNull();

    const field = el.querySelector<HTMLInputElement>('#request-student')!;
    const choose = async (name: string) => {
      field.dispatchEvent(new Event('focusin'));
      field.dispatchEvent(new Event('focus'));
      await settle();
      const option = await vi.waitFor(() => {
        const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
        const one = options.find((o) => o.textContent!.includes(name));
        expect(one).toBeDefined();
        return one!;
      });
      option.click();
      await settle();
    };
    await choose('Layan Ahmed');
    expect(students).toHaveBeenCalledWith('ruh', '', 20);
    expect(studentToWriteAbout).toHaveBeenLastCalledWith('s1');
    type('#conversation-message', 'Hello');

    type('#request-student', 'Yousef');
    await settle();
    expect(el.querySelector('form')).toBeNull();
    await choose('Yousef Ahmed');
    expect(studentToWriteAbout).toHaveBeenLastCalledWith('s2');
    expect(el.querySelector<HTMLTextAreaElement>('#conversation-message')!.value).toBe('Hello');
  });
});
