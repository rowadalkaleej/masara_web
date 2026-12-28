import { TestBed } from '@angular/core/testing';
import { ProgressReport, ReportContent } from './data-access/report-models';
import { API, CONFLICT, openIep } from './testing/open-iep';
import { dialog, dialogGone } from './testing/page-actions';
import { draftForMona, draftReport, publishedReport } from './testing/report-data';
import { words } from './testing/words';

const REPORT = `${API}/reports/r1`;
const SCOPE = '/api/v1/identity/me/special-education-scope';
const refused = (code: string) => [{ code }, { status: 409, statusText: 'Conflict' }] as const;

async function open(report: ProgressReport, { query = '', isSupervisor = true } = {}) {
  const page = await openIep(`/iep/reports/r1${query}`);
  page.http.expectOne(SCOPE).flush({ isHeadSupervisor: isSupervisor, supervisorBranches: [] });
  page.http.expectOne(REPORT).flush(report);
  await page.render();
  const objective = (name: string) =>
    [...page.el.querySelectorAll('.objective')].find((o) => o.textContent!.includes(name))!;
  const field = (id: string) => document.querySelector<HTMLTextAreaElement>(`#${id}`);
  return {
    ...page,
    objective,
    field,
    write: async (id: string, text: string) => {
      field(id)!.value = text;
      field(id)!.dispatchEvent(new Event('input'));
      await page.render();
    },
    save: (root: ParentNode) => page.click(page.button('common.save', root)),
    /** Answers a change, and says what was sent. */
    answer: async (path: string, with_: ProgressReport) => {
      const sent = page.http.expectOne(`${REPORT}/${path}`);
      sent.flush(with_);
      await page.render();
      return sent.request;
    },
  };
}
const messageCard = (el: Element) => el.querySelector<HTMLElement>('app-report-text')!;
/** A session was held meanwhile. */
const held19: ReportContent = {
  ...draftReport.content,
  sessions: { ...draftReport.content.sessions!, held: 19, total: 27 },
};

describe('a Draft of a progress report', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove()));

  it('shows a Supervisor each objective with its bar and word, and who wrote what', async () => {
    const { el, objective } = await open(draftReport);
    expect(words(el.querySelector('.facts app-tag'))).toBe('iep.report.statuses.Draft');
    const animals = objective('Names animals');
    expect(animals.querySelectorAll('.bar .filled')).toHaveLength(4);
    expect(words(animals)).toContain('Name them in the story too');
    expect(words(animals)).toMatch(/iep.report.note.title She was tired in May Mona/);
    expect(words(objective('Waits for her turn'))).toContain('iep.objectives.statuses.NotStarted');
  });

  it('takes a comment to the guardian, saved by itself with the version', async () => {
    const page = await open(draftReport);
    const starts = page.objective('Starts a task');
    await page.click(page.button('iep.report.comment.add', starts));
    expect(document.activeElement).toBe(page.field('report-comment-o4'));
    await page.write('report-comment-o4', ' Well done ');
    await page.save(starts);
    const sent = await page.answer('objectives/o4/comment', {
      ...draftReport,
      version: 8,
      objectives: draftReport.objectives.map((o) =>
        o.objectiveId === 'o4' ? { ...o, comment: 'Well done' } : o,
      ),
    });
    expect(sent.method).toBe('PUT');
    expect(sent.body).toEqual({ text: 'Well done' });
    expect(sent.headers.get('If-Match')).toBe('"7"');
    expect(words(starts)).toContain('Well done');
    expect(page.field('report-comment-o4')).toBeNull();
    expect(words(page.el.querySelector('[role=status]'))).toBe('');
  });

  it('gives who is responsible for an objective the internal note alone', async () => {
    const page = await open(draftForMona, { isSupervisor: false });
    const buttons = [...page.el.querySelectorAll('button')].map(words);
    expect(buttons).toEqual(['iep.edit iep.report.note.title Names animals']);
    await page.click(page.button('iep.edit', page.objective('Names animals')));
    expect([...page.el.querySelectorAll('textarea')].map((t) => t.id)).toEqual(['report-note-o1']);
    await page.write('report-note-o1', '');
    await page.save(page.objective('Names animals'));
    const sent = await page.answer('objectives/o1/note', draftForMona);
    expect(sent.body).toEqual({ text: '' });
  });

  it('says that the numbers changed when a save brings others, and keeps what is typed elsewhere', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.report.comment.add', page.objective('Starts a task')));
    await page.write('report-comment-o4', 'Half a sentence');
    await page.click(page.button('iep.edit', messageCard(page.el)));
    await page.write('report-message-', 'Better');
    await page.save(messageCard(page.el));
    await page.answer('comment', {
      ...draftReport,
      content: { ...held19, message: 'Better' },
      version: 8,
    });
    expect(words(page.el.querySelector('[role=status]'))).toBe('iep.report.numbersChanged');
    expect(page.field('report-comment-o4')!.value).toBe('Half a sentence');
  });

  it('keeps what is typed when somebody else was faster, and sends it with the newer version', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.edit', messageCard(page.el)));
    await page.write('report-message-', 'Mine');
    await page.save(messageCard(page.el));
    page.http.expectOne(`${REPORT}/comment`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(REPORT).flush({ ...draftReport, version: 9 });
    await page.render();
    expect(words(messageCard(page.el).querySelector('[role=alert]'))).toBe('iep.report.conflict');
    expect(page.field('report-message-')!.value).toBe('Mine');
    await page.save(messageCard(page.el));
    expect((await page.answer('comment', draftReport)).headers.get('If-Match')).toBe('"9"');
  });

  describe('when somebody else saves a text while one is typed', () => {
    const empty = { ...draftReport, content: { ...draftReport.content, message: null } };
    const theirs = {
      ...draftReport,
      content: { ...draftReport.content, message: 'Theirs' },
      version: 9,
    };
    const alert = (page: { el: Element }) =>
      words(messageCard(page.el).querySelector('[role=alert]'));

    it('keeps the first message open after a conflict, beside theirs, and publishes nothing', async () => {
      const page = await open(empty);
      await page.write('report-message-', 'Mine');
      await page.save(messageCard(page.el));
      page.http.expectOne(`${REPORT}/comment`).flush(...CONFLICT);
      await page.render();
      page.http.expectOne(REPORT).flush(theirs);
      await page.render();
      expect(page.field('report-message-')!.value).toBe('Mine');
      expect(alert(page)).toBe('iep.report.conflict');
      expect(words(messageCard(page.el).querySelector('.theirs'))).toBe(
        'iep.report.savedMeanwhile Theirs',
      );
      await page.click(page.button('iep.report.publish.open'));
      expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.report.publish.unsaved');
      await page.router.navigateByUrl('/iep/today');
      expect(page.asked.map((a) => a.titleKey)).toEqual(['common.unsavedTitle']);
    });

    it('keeps it also when it was another text that was saved, and Cancel shows theirs', async () => {
      const page = await open(empty);
      await page.write('report-message-', 'Mine');
      await page.click(page.button('iep.report.comment.add', page.objective('Starts a task')));
      await page.write('report-comment-o4', 'Well done');
      await page.save(page.objective('Starts a task'));
      await page.answer('objectives/o4/comment', theirs);
      expect(page.field('report-message-')!.value).toBe('Mine');
      expect(words(messageCard(page.el).querySelector('.theirs'))).toContain('Theirs');
      await page.click(page.button('common.cancel', messageCard(page.el)));
      expect(page.field('report-message-')).toBeNull();
      expect(words(messageCard(page.el))).toContain('Theirs');
    });

    it('says so too when they took the text away', async () => {
      const page = await open(draftReport);
      const animals = page.objective('Names animals');
      await page.click(page.button('iep.report.note.title', animals));
      await page.write('report-note-o1', 'Mine');
      await page.click(page.button('iep.edit', messageCard(page.el)));
      await page.write('report-message-', 'Better');
      await page.save(messageCard(page.el));
      const objectives = draftReport.objectives.map((o) => ({ ...o, note: null }));
      await page.answer('comment', { ...draftReport, objectives });
      expect(page.field('report-note-o1')!.value).toBe('Mine');
      expect(words(animals.querySelector('.theirs'))).toBe('iep.report.removedMeanwhile');
    });

    it('does not take a field that was emptied again for a text to take away', async () => {
      const page = await open(empty);
      await page.write('report-message-', 'Mine');
      await page.write('report-message-', '');
      await page.click(page.button('iep.report.comment.add', page.objective('Starts a task')));
      await page.write('report-comment-o4', 'Well done');
      await page.save(page.objective('Starts a task'));
      await page.answer('objectives/o4/comment', theirs);
      expect(page.field('report-message-')).toBeNull();
      expect(words(messageCard(page.el))).toContain('Theirs');
    });

    it('keeps what is typed while the text before it is being saved', async () => {
      const page = await open(empty);
      await page.write('report-message-', 'First');
      await page.save(messageCard(page.el));
      await page.write('report-message-', 'First and more');
      await page.answer('comment', {
        ...empty,
        content: { ...empty.content, message: 'First' },
        version: 8,
      });
      expect(page.field('report-message-')!.value).toBe('First and more');
      expect(messageCard(page.el).querySelector('.theirs')).toBeNull();
      await page.save(messageCard(page.el));
      const sent = await page.answer('comment', draftReport);
      expect(sent.body).toEqual({ text: 'First and more' });
      expect(page.field('report-message-')).toBeNull();
    });

    it('keeps the text also when the report cannot be read any more', async () => {
      const page = await open(empty);
      await page.write('report-message-', 'Mine');
      await page.save(messageCard(page.el));
      page.http.expectOne(`${REPORT}/comment`).flush(...CONFLICT);
      await page.render();
      page.http
        .expectOne(REPORT)
        .flush({ code: 'iep.reports.not_found' }, { status: 404, statusText: 'Not found' });
      await page.render();
      expect(words(page.el.querySelector('.not-saved'))).toContain('Mine');
    });

    it('keeps the reason of a discard that came too late', async () => {
      const page = await open(draftReport);
      await page.click(page.button('iep.report.discard.open'));
      await page.write('discard-reason', 'Too early');
      await page.click(page.button('iep.report.discard.send', dialog()!));
      page.http.expectOne(`${REPORT}/discard`).flush(...refused('iep.reports.draft_only'));
      await page.render();
      page.http.expectOne(REPORT).flush(publishedReport);
      await page.render();
      await dialogGone(page);
      expect(words(page.el.querySelector('.not-saved'))).toContain('Too early');
    });
  });

  it('never shows an objective the progress of another one', async () => {
    const [animals, , ...others] = draftReport.content.skills!;
    const content = { ...draftReport.content, skills: [animals, ...others] };
    const { objective } = await open({ ...draftReport, content });
    // The second one has no skill now. The others are found by their name.
    expect(objective('Asks for what she wants').querySelector('app-skill-steps')).toBeNull();
    expect(objective('Names animals').querySelectorAll('.filled')).toHaveLength(4);
    expect(words(objective('Starts a task'))).toContain('iep.report.words.Progressing');
    TestBed.resetTestingModule();
    // With two of one name nobody knows which is which.
    const twins = draftReport.objectives.map((o) => ({ ...o, performance: animals.name }));
    const second = await open({ ...draftReport, objectives: twins, content });
    expect(second.el.querySelector('app-skill-steps')).toBeNull();
  });

  it('shows exactly the letter of the guardian, and keeps what is typed behind it', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.edit', messageCard(page.el)));
    await page.write('report-message-', 'Not saved');
    await page.click(page.link('iep.report.preview.open'));
    expect(page.router.url).toBe('/iep/reports/r1?view=guardian');
    const letter = page.el.querySelector('app-report-letter')!;
    expect(words(letter.querySelector('.message'))).toContain('A good term.');
    expect(words(letter)).not.toMatch(/tired|Mona/);
    expect(words(page.el.querySelector('.preview'))).toBe(
      'iep.report.preview.Draft iep.report.preview.unsaved',
    );
    expect(messageCard(page.el).closest('[hidden]')).not.toBeNull();
    // The skills open here too.
    await page.click(page.link('Names animals'));
    expect(page.router.url).toBe('/iep/reports/r1?view=guardian&skill=0');
    await page.click(page.link('iep.report.preview.close'));
    expect(page.router.url).toBe('/iep/reports/r1');
    expect(page.field('report-message-')!.value).toBe('Not saved');
  });

  describe('is published', () => {
    const press = (page: Awaited<ReturnType<typeof open>>) =>
      page.click(page.button('iep.report.publish.open'));

    it('after a question that says who gets it, as the Supervisor read it', async () => {
      const page = await open(draftReport);
      page.confirms.answer = false;
      await press(page);
      page.http.expectNone(`${REPORT}/publish`);
      expect(page.asked.at(-1)).toMatchObject({
        messageKey: 'iep.report.publish.message',
        params: { name: 'Sara' },
      });
      page.confirms.answer = true;
      await press(page);
      const sent = await page.answer('publish', publishedReport);
      expect(sent.body).toEqual({ fingerprint: 'f1' });
      expect(sent.headers.get('If-Match')).toBe('"7"');
      expect(words(page.el.querySelector('.facts app-tag'))).toBe('iep.report.statuses.Published');
      expect(page.el.querySelectorAll('textarea')).toHaveLength(0);
    });

    it('only once the message is written and saved', async () => {
      const empty = { ...draftReport, content: { ...draftReport.content, message: null } };
      const page = await open(empty);
      // The field stands open until there is one.
      await press(page);
      expect(words(page.el.querySelector('[role=alert]'))).toBe(
        'iep.errors.reports.comment_needed',
      );
      expect(document.activeElement).toBe(page.field('report-message-'));
      await page.write('report-message-', 'A good term');
      await press(page);
      expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.report.publish.unsaved');
      expect(page.asked).toHaveLength(0);
    });

    it('not when it says something else by now: the new numbers are shown, and then it can be', async () => {
      const page = await open(draftReport);
      await press(page);
      page.http.expectOne(`${REPORT}/publish`).flush(...refused('iep.reports.content_changed'));
      await page.render();
      page.http.expectOne(REPORT).flush({ ...draftReport, content: held19, fingerprint: 'f2' });
      await page.render();
      expect(words(page.el.querySelector('[role=status]'))).toBe('iep.report.numbersChanged');
      expect(page.el.querySelector('[role=alert]')).toBeNull();
      await press(page);
      expect((await page.answer('publish', publishedReport)).body).toEqual({ fingerprint: 'f2' });
      expect(words(page.el.querySelector('[role=status]'))).toBe('');
    });

    it('not while the guardians see nothing of the IEP', async () => {
      const page = await open({ ...draftReport, isShownToGuardians: false });
      expect(page.button('iep.report.publish.open')!.disabled).toBe(true);
      expect(words(page.el.querySelector('.not-shown'))).toBe('iep.report.notShown');
    });
  });

  it('is discarded with a reason, and stays to be read', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.report.discard.open'));
    const send = () => page.click(page.button('iep.report.discard.send', dialog()!));
    await send();
    page.http.expectNone(`${REPORT}/discard`);
    await page.write('discard-reason', 'Too early');
    await send();
    const sent = await page.answer('discard', {
      ...publishedReport,
      status: 'Discarded',
      published: null,
      openings: [],
      discarded: { reason: 'Too early', by: draftReport.created.by, at: '2026-06-16T08:00:00Z' },
    });
    expect(sent.body).toEqual({ reason: 'Too early' });
    await dialogGone(page);
    expect(words(page.el.querySelector('.facts'))).toContain('Too early');
    expect(page.el.querySelector('.discussion')).toBeNull();
    expect(page.button('iep.report.publish.open')).toBeUndefined();
  });

  it('keeps the text on an objective that the report leaves out meanwhile, and all others', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.report.comment.add', page.objective('Greets by herself')));
    await page.write('report-comment-o6', 'Another one');
    await page.click(page.button('iep.report.comment.add', page.objective('Starts a task')));
    await page.write('report-comment-o4', ' Well done ');
    await page.save(page.objective('Starts a task'));
    page.http
      .expectOne(`${REPORT}/objectives/o4/comment`)
      .flush({ code: 'iep.objectives.not_found' }, { status: 404, statusText: 'Not found' });
    await page.render();
    const without = (list: readonly { status: string }[]) => list.filter((_, i) => i !== 3);
    page.http.expectOne(REPORT).flush({
      ...draftReport,
      objectives: without(draftReport.objectives),
      content: { ...draftReport.content, skills: without(draftReport.content.skills!) },
    });
    await page.render();
    expect(page.objective('Starts a task')).toBeUndefined();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.report.objectiveLeftOut');
    const kept = page.el.querySelector('.not-saved')!;
    expect(words(kept)).toContain('Starts a task');
    expect(words(kept)).toContain('Well done');
    expect(page.field('report-comment-o6')!.value).toBe('Another one');
    // It is there until it is put away, and leaving asks first.
    await page.router.navigateByUrl('/iep/today');
    expect(page.asked.at(-1)!.titleKey).toBe('common.unsavedTitle');
  });

  it('says that it no longer changes when somebody published it meanwhile', async () => {
    const page = await open(draftReport);
    await page.click(page.button('iep.edit', messageCard(page.el)));
    await page.write('report-message-', 'Late');
    await page.save(messageCard(page.el));
    page.http.expectOne(`${REPORT}/comment`).flush(...refused('iep.reports.draft_only'));
    await page.render();
    page.http.expectOne(REPORT).flush(publishedReport);
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.reports.draft_only');
    expect(page.el.querySelector('textarea')).toBeNull();
    // What was typed can still be copied, and is put away by hand.
    expect(words(page.el.querySelector('.not-saved'))).toContain('Late');
    await page.click(page.button('common.close', page.el.querySelector('.not-saved')!));
    expect(page.el.querySelector('.not-saved')).toBeNull();
  });
});

describe('a published progress report', () => {
  it('is only read, and says who opened it', async () => {
    const { el } = await open(publishedReport);
    expect(el.querySelectorAll('button, textarea')).toHaveLength(0);
    expect(words(el.querySelector('.openings'))).toMatch(/^Ahmed · 17\/06\/2026/);
    TestBed.resetTestingModule();
    const erased = { guardian: null, openedAt: '2026-06-18T08:00:00Z' };
    const two = await open({ ...publishedReport, openings: [erased, erased] });
    expect(words(two.el.querySelector('.openings'))).toMatch(
      /^common\.formerGuardian · 18.*common\.formerGuardian · 18/,
    );
    TestBed.resetTestingModule();
    const unopened = await open({ ...publishedReport, openings: [] });
    expect(words(unopened.el.querySelector('.openings'))).toBe('iep.report.notOpened');
  });

  it.each([
    { discussionId: 'c1', isSupervisor: false, href: '/conversations/c1' },
    {
      discussionId: null,
      isSupervisor: true,
      href: '/conversations/report-discussion?reportId=r1',
    },
    { discussionId: null, isSupervisor: false, href: undefined },
  ])('leads to its discussion: $href', async ({ discussionId, isSupervisor, href }) => {
    const { el } = await open({ ...publishedReport, discussionId }, { isSupervisor });
    expect(el.querySelector('.discussion a')?.getAttribute('href')).toBe(href);
  });
});

it('says why there is no report to show', async () => {
  const page = await openIep('/iep/reports/r1');
  page.http.expectOne(SCOPE).flush(null, { status: 503, statusText: 'Unavailable' });
  page.http
    .expectOne(REPORT)
    .flush({ code: 'iep.reports.not_found' }, { status: 404, statusText: 'Not found' });
  await page.render();
  expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.reports.not_found');
});
