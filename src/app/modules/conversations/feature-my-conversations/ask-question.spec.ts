import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ConversationDetails } from '../data-access/models';
import { conversation, render } from '../testing';
import { AskQuestion } from './ask-question';

const layan = { studentId: 's1', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan Ahmed' };
const omar = { studentId: 's2', fullNameAr: 'عمر أحمد', fullNameEn: 'Omar Ahmed' };

describe('AskQuestion', () => {
  async function setUp(ask = vi.fn(), children = [layan]) {
    const screen = await render(AskQuestion, { api: { ask, myChildren: () => of(children) } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...screen, ask, navigate };
  }

  it('asks for a title and a message before sending, blanks not counting', async () => {
    const { el, type, submit, ask } = await setUp();
    type('#question-title', '   ');
    await submit();

    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(2);
    expect(el.textContent).toContain('validation.required');
    expect(ask).not.toHaveBeenCalled();
  });

  it('refuses a title over 150 characters and a message over 4000', async () => {
    const { el, type, submit, ask } = await setUp();
    type('#question-title', 'x'.repeat(151));
    type('#question-message', 'x'.repeat(4001));
    await submit();

    expect(el.textContent!.match(/validation\.max_length/g)).toHaveLength(2);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks which child when there are several', async () => {
    const { el, type, submit, ask } = await setUp(vi.fn(), [layan, omar]);
    type('#question-title', 'Homework help');
    type('#question-message', 'How can I help?');
    await submit();

    expect(el.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(ask).not.toHaveBeenCalled();
  });

  it('isolates the direction of the names of the children, in the list and once chosen', async () => {
    const { el, settle } = await setUp(vi.fn(), [layan, omar]);
    el.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
    expect(options.map((o) => o.querySelector('bdi')?.textContent)).toEqual([
      'Layan Ahmed',
      'Omar Ahmed',
    ]);

    options[1].click();
    await settle();
    expect(el.querySelector('mat-select bdi')?.textContent).toBe('Omar Ahmed');
  });

  it('posts the question about the only child, trimmed, and opens the conversation', async () => {
    const { type, submit, ask, navigate } = await setUp(vi.fn(() => of(conversation)));
    type('#question-title', ' Homework help ');
    type('#question-message', 'How can I help at home?\n');
    await submit();

    expect(ask).toHaveBeenCalledExactlyOnceWith({
      studentId: 's1',
      title: 'Homework help',
      message: 'How can I help at home?',
    });
    expect(navigate).toHaveBeenCalledWith(['/conversations', 'c1']);
  });

  it('sends the question but opens nothing when the guardian has left the page meanwhile', async () => {
    const sent = new Subject<ConversationDetails>();
    const { fixture, type, submit, navigate } = await setUp(vi.fn(() => sent));
    type('#question-title', 'Homework help');
    type('#question-message', 'How can I help?');
    await submit();
    fixture.destroy();
    // Still listened to: unsubscribing would abort the request.
    expect(sent.observed).toBe(true);

    sent.next(conversation);
    sent.complete();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("shows the API's refusal and keeps what was written", async () => {
    const refusal = { status: 404, code: 'conversations.questions.student_not_found', title: '' };
    const { el, type, submit, navigate } = await setUp(vi.fn(() => throwError(() => refusal)));
    type('#question-title', 'Homework help');
    type('#question-message', 'How can I help?');
    await submit();

    expect(el.textContent).toContain('conversations.errors.questions.student_not_found');
    expect(el.querySelector<HTMLInputElement>('#question-title')!.value).toBe('Homework help');
    expect(navigate).not.toHaveBeenCalled();
  });

  it("says the student's branch is inactive, keeps what was written and stays on the page", async () => {
    const refusal = { status: 409, code: 'conversations.questions.branch_inactive', title: '' };
    const { el, type, submit, navigate } = await setUp(vi.fn(() => throwError(() => refusal)));
    type('#question-title', 'Homework help');
    type('#question-message', 'How can I help?');
    await submit();

    expect(el.querySelector('[role="alert"]')!.textContent).toBe(
      'conversations.errors.questions.branch_inactive',
    );
    expect(el.querySelector<HTMLInputElement>('#question-title')!.value).toBe('Homework help');
    expect(el.querySelector<HTMLTextAreaElement>('#question-message')!.value).toBe(
      'How can I help?',
    );
    expect(navigate).not.toHaveBeenCalled();
  });
});
