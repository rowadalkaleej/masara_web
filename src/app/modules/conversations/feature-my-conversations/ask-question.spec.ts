import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { expectFocusWaitsOn } from '@shared/testing';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { ConversationDetails, MB } from '../data-access/models';
import { buttonIn, conversation, descriptionOf, fileOf, pagesAbove, render } from '../testing';
import { AskQuestion } from './ask-question';

const layan = { studentId: 's1', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan Ahmed' };
const omar = { studentId: 's2', fullNameAr: 'عمر أحمد', fullNameEn: 'Omar Ahmed' };

describe('AskQuestion', () => {
  async function setUp(ask = vi.fn(), children = [layan]) {
    const screen = await render(AskQuestion, { api: { ask, myChildren: () => of(children) } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...screen, ask, navigate };
  }

  it('draws grey fields until the children are read', async () => {
    const { el } = await render(AskQuestion, { api: { myChildren: () => NEVER } });
    expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('stands under the conversations of the guardian', async () => {
    const { el } = await setUp();
    expect(pagesAbove(el)).toEqual([['nav.myConversations', '/conversations']]);
  });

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

    expect(ask).toHaveBeenCalledExactlyOnceWith(
      { studentId: 's1', title: 'Homework help', message: 'How can I help at home?' },
      [],
    );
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

  it('sends once while it waits, and keeps the focus on Send after a failure', async () => {
    const answer = new Subject<ConversationDetails>();
    const { el, type, settle, ask } = await setUp(vi.fn(() => answer));
    type('#question-title', 'Homework help');
    type('#question-message', 'How can I help?');
    const send = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    send.focus();
    send.click();
    await settle();
    expectFocusWaitsOn('conversations.ask.send');
    send.click();
    expect(ask).toHaveBeenCalledTimes(1);

    answer.error({ status: 503, code: 'unexpected', title: '' });
    await settle();
    expect(document.activeElement).toBe(send);
    send.click();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('sends the files picked and not removed, with no message needed beside them', async () => {
    const { el, type, submit, pick, press, ask } = await setUp(vi.fn(() => of(conversation)));
    const photo = fileOf('homework.png', 'image/png', 1.5 * MB);
    const report = fileOf('report.pdf', 'application/pdf', 200 * 1024);
    type('#question-title', 'Homework help');
    await pick(photo);
    await pick(report);
    const rows = () => [...el.querySelectorAll('app-attachment-picker li')];
    expect(rows().map((r) => r.querySelector('bdi')!.textContent)).toEqual([
      'homework.png',
      'report.pdf',
    ]);
    expect(rows()[0].textContent).toContain('conversations.files.size.mb');
    expect(rows()[1].textContent).toContain('conversations.files.size.kb');

    await press('conversations.files.remove', rows()[0]);
    expect(rows()).toHaveLength(1);
    await submit();
    expect(ask).toHaveBeenCalledExactlyOnceWith(
      { studentId: 's1', title: 'Homework help', message: '' },
      [report],
    );
  });

  it('asks for the message again when the only file is removed', async () => {
    const { el, type, submit, pick, press, ask } = await setUp();
    type('#question-title', 'Homework help');
    await pick(fileOf('homework.png', 'image/png'));
    await press('conversations.files.remove');
    await submit();

    expect(el.textContent).toContain('validation.required');
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([
    ['photo.png', 'image/png', 5],
    ['report.pdf', 'application/pdf', 10],
    ['voice.m4a', 'audio/x-m4a', 20],
    ['film.mp4', 'video/mp4', 50],
    // A browser that does not know the type: the extension tells the kind.
    ['voice.weba', '', 20],
  ])('refuses %s over the limit of its kind and takes it at the limit', async (name, type, mb) => {
    const { el, pick } = await setUp();
    await pick(fileOf(name, type, mb * MB + 1));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(0);
    expect(el.querySelector('app-attachment-picker [role="alert"]')!.textContent).toContain(
      'conversations.files.refused.too_large',
    );

    await pick(fileOf(name, type, mb * MB));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(1);
    expect(el.querySelector('app-attachment-picker [role="alert"]')).toBeNull();
  });

  it.each([
    ['photo.jpg', 'image/jpeg'],
    ['photo.webp', 'image/webp'],
    ['voice.mp3', 'audio/mpeg'],
    ['voice.wav', 'audio/x-wav'],
    ['voice.ogg', 'application/ogg'],
    ['voice.weba', 'audio/webm'],
    ['film.mov', 'video/quicktime'],
    ['film.webm', 'video/webm'],
    // The type is not one we know, the extension is.
    ['REPORT.PDF', 'application/octet-stream'],
  ])('takes %s (%s)', async (name, type) => {
    const { el, pick } = await setUp();
    await pick(fileOf(name, type));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(1);
  });

  it.each([
    ['film.avi', 'video/x-msvideo'],
    ['song.flac', 'audio/flac'],
    ['song.aac', 'audio/aac'],
    ['photo.heic', 'image/heic'],
    ['photo.gif', 'image/gif'],
    ['photo.heic', ''],
    ['noextension', ''],
  ])('refuses %s (%s), which the API does not take', async (name, type) => {
    const { el, pick } = await setUp();
    await pick(fileOf(name, type));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(0);
    expect(el.textContent).toContain('conversations.files.refused.type');
  });

  it('offers only the accepted formats in the file dialog', async () => {
    const { el } = await setUp();
    const accept = el.querySelector<HTMLInputElement>('input[type="file"]')!.accept.split(',');
    expect(accept).toEqual(expect.arrayContaining(['image/png', '.m4a', '.weba', '.mov']));
    expect(accept.filter((a) => a.includes('*'))).toEqual([]);
  });

  it('moves focus to the next Remove button, or to Attach after the last', async () => {
    const { el, pick, press } = await setUp();
    const removes = () => [...el.querySelectorAll('app-attachment-picker li button')];
    await pick(...['a', 'b', 'c'].map((n) => fileOf(`${n}.png`, 'image/png')));

    await press('conversations.files.remove', el.querySelectorAll('app-attachment-picker li')[1]);
    expect(removes()).toHaveLength(2);
    expect(document.activeElement).toBe(removes()[1]);

    await press('conversations.files.remove', el.querySelectorAll('app-attachment-picker li')[1]);
    expect(document.activeElement).toBe(buttonIn(el, 'conversations.files.attach'));
  });

  it('describes the Attach button with the limits', async () => {
    const { el } = await setUp();
    expect(descriptionOf(buttonIn(el, 'conversations.files.attach')!)).toContain(
      'conversations.files.hint',
    );
  });

  it('refuses a sixth file, and a file of another type', async () => {
    const { el, pick } = await setUp();
    await pick(fileOf('letter.docx', 'application/msword'));
    expect(el.textContent).toContain('conversations.files.refused.type');

    await pick(...Array.from({ length: 6 }, (_, i) => fileOf(`${i}.png`, 'image/png')));
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(5);
    expect(el.textContent).toContain('conversations.errors.attachments.too_many');
  });

  it.each([
    ['type', { status: 400, code: 'conversations.attachments.type', title: '' }],
    [
      'too_large',
      {
        status: 400,
        code: 'conversations.attachments.too_large',
        title: '',
        args: { maxBytes: 5 * MB },
      },
    ],
    [
      'too_many',
      {
        status: 400,
        code: 'validation.failed',
        title: '',
        errors: [{ field: 'files', code: 'conversations.attachments.too_many' }],
      },
    ],
  ])("shows the API's refusal of files (%s), keeping them picked", async (key, refusal) => {
    const { el, type, submit, pick } = await setUp(vi.fn(() => throwError(() => refusal)));
    type('#question-title', 'Homework help');
    await pick(fileOf('homework.png', 'image/png'));
    await submit();

    expect(el.textContent).toContain(`conversations.errors.attachments.${key}`);
    expect(el.querySelectorAll('app-attachment-picker li')).toHaveLength(1);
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
