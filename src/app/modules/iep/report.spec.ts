import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { canBePressed, expectFocusOn, expectFocusWaitsOn, whyNot } from '@shared/testing';
import { ProgressReport, ReportContent } from './data-access/report-models';
import { sara } from './testing/iep-data';
import { API, CONFLICT, openIep } from './testing/open-iep';
import { arrivedAt, dialog, dialogGone } from './testing/page-actions';
import {
  draftForMona,
  draftReport,
  ofFirstTerm,
  publishedForSupervisor,
  publishedReport,
  updateDraft,
} from './testing/report-data';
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

  it('keeps its title while it loads, so that it is read once', async () => {
    const page = await openIep('/iep/reports/r1');
    const title = page.el.querySelector('h1')!;
    expect(title.textContent).toContain('iep.report.title');
    page.http.expectOne(REPORT).flush(draftReport);
    await page.render();
    expect(page.el.querySelector('.objective')).not.toBeNull();
    expect(page.el.querySelectorAll('h1')).toHaveLength(1);
    expect(page.el.querySelector('h1')).toBe(title);
  });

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

    it('once at a time, and again after an error, with the focus on its button', async () => {
      const page = await open(draftReport);
      page.button('iep.report.publish.open')!.focus();
      await press(page);
      expectFocusWaitsOn('iep.report.publish.open');
      await press(page);
      expect(page.asked).toHaveLength(1);
      page.http
        .expectOne(`${REPORT}/publish`)
        .flush(null, { status: 503, statusText: 'Unavailable' });
      await page.render();
      expect(canBePressed(expectFocusOn('iep.report.publish.open'))).toBe(true);
      await press(page);
      await page.answer('publish', publishedReport);
    });

    it('not while the guardians see nothing of the IEP', async () => {
      const page = await open({ ...draftReport, isShownToGuardians: false });
      expect(whyNot(page.button('iep.report.publish.open')!)).toBe('iep.report.notShown');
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
      discarded: { reason: 'Too early', code: null, by: sara, at: '2026-06-16T08:00:00Z' },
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

  it('leads to the report request that it was made for', async () => {
    const made = await open({ ...draftReport, reportRequestId: 'c1' });
    expect(made.el.querySelector('.facts .request a')!.getAttribute('href')).toBe(
      '/conversations/c1',
    );
    TestBed.resetTestingModule();
    const other = await open(draftReport);
    expect(other.el.querySelector('.facts .request')).toBeNull();
  });
});

/** The text beside a title of the first card. */
const fact = (el: Element, title: string) =>
  words(
    [...el.querySelectorAll('.facts dt')].find((dt) => words(dt) === title)?.nextElementSibling,
  );
const header = (el: Element) => el.querySelector('app-page-header')!;

describe('a report that the system prepared', () => {
  const created = { by: null, at: '2026-06-15T08:00:00Z' };

  it('says so, and which term it is about', async () => {
    const { el } = await open({ ...draftReport, ...ofFirstTerm, created });
    expect(fact(el, 'iep.report.kind')).toBe('iep.report.kinds.Term · First term, 2025/2026');
    expect(fact(el, 'iep.report.createdBy')).toBe('iep.report.preparedBySystem · 15/06/2026');
    TestBed.resetTestingModule();
    const final = await open({ ...draftReport, kind: 'Final', created });
    expect(fact(final.el, 'iep.report.kind')).toBe('iep.report.kinds.Final');
    TestBed.resetTestingModule();
    // One for days that a Supervisor chose is simply a report.
    expect(fact((await open(draftReport)).el, 'iep.report.kind')).toBe('');
  });

  it.each([
    ['IepReopened', 'IepReopened'],
    ['ReportWithdrawn', 'ReportWithdrawn'],
    // One that this page does not know yet.
    ['SomethingNew', 'other'],
  ])('and discarded again (%s) has the reason in words, and no name', async (sent, text) => {
    const code = sent as 'IepReopened';
    const discarded = { by: null, reason: null, code, at: '2026-06-20T08:00:00Z' };
    const { el } = await open({ ...draftReport, status: 'Discarded', canEdit: false, discarded });
    expect(fact(el, 'iep.report.discardedBy')).toBe('iep.history.bySystem · 20/06/2026');
    expect(fact(el, 'iep.actions.reason')).toBe(`iep.report.discardCodes.${text}`);
  });
});

describe('an updated version', () => {
  const NEW_VERSION = `${REPORT}/new-version`;
  const MAKE = 'iep.report.newVersion.open';
  type Page = Awaited<ReturnType<typeof open>>;
  /** Its Draft opens at its own address. */
  const opensDraft = async (page: Page) => {
    await arrivedAt(page, '/iep/reports/r2');
    page.http.expectOne(`${API}/reports/r2`).flush(updateDraft);
    await page.render();
    expect(page.button('iep.report.publish.open')).toBeDefined();
  };

  it('is offered beside the notice that the data changed, and opens as a Draft', async () => {
    const page = await open({ ...publishedForSupervisor, dataChanged: true });
    const notice = page.el.querySelector('.data-changed')!;
    expect(words(notice)).toContain('iep.report.dataChanged.title');
    expect(page.button(MAKE, header(page.el))).toBeUndefined();
    await page.click(page.button(MAKE, notice));
    const sent = page.http.expectOne(NEW_VERSION);
    expect(sent.request.method).toBe('POST');
    expect(sent.request.body).toBeNull();
    sent.flush(updateDraft, { status: 201, statusText: 'Created' });
    await opensDraft(page);
    // The guardians go on reading the one before.
    expect(fact(page.el, 'iep.report.status')).toContain('iep.report.draftHintUpdate');
  });

  it('is a quiet button without changed data, and there for nobody else', async () => {
    const page = await open(publishedForSupervisor);
    expect(page.el.querySelector('.data-changed')).toBeNull();
    const quiet = page.button(MAKE, header(page.el))!;
    expect(quiet.classList).toContain('mat-mdc-outlined-button');
    TestBed.resetTestingModule();
    const reader = await open({ ...publishedReport, dataChanged: true }, { isSupervisor: false });
    expect(reader.el.querySelector('.data-changed')).not.toBeNull();
    expect(reader.el.querySelectorAll('button')).toHaveLength(0);
  });

  it('that somebody made meanwhile is opened instead of a second one', async () => {
    const page = await open(publishedForSupervisor);
    await page.click(page.button(MAKE));
    page.http
      .expectOne(NEW_VERSION)
      .flush(
        { code: 'iep.reports.new_version_exists', draftId: 'r2' },
        { status: 409, statusText: 'Conflict' },
      );
    await opensDraft(page);
  });

  it('that waits as a Draft is a link in place of the button', async () => {
    const { versions } = updateDraft;
    const report = { ...publishedForSupervisor, canMakeNewVersion: false, versions };
    const { el, button } = await open({ ...report, dataChanged: true });
    expect(button(MAKE)).toBeUndefined();
    expect(el.querySelector('.data-changed a')!.getAttribute('href')).toBe('/iep/reports/r2');
  });

  it('is refused once the IEP was reopened, and the report is read again', async () => {
    const page = await open(publishedForSupervisor);
    await page.click(page.button(MAKE));
    page.http.expectOne(NEW_VERSION).flush(...refused('iep.reports.iep_reopened'));
    await page.render();
    page.http.expectOne(REPORT).flush(publishedReport);
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.reports.iep_reopened');
    expect(page.button(MAKE)).toBeUndefined();
  });

  it('says before it is published that it takes the place of the one before', async () => {
    const page = await open({ ...updateDraft, id: 'r1' });
    page.confirms.answer = false;
    await page.click(page.button('iep.report.publish.open'));
    expect(page.asked.at(-1)).toMatchObject({ messageKey: 'iep.report.publish.messageUpdate' });
  });
});

describe('the title bar of a report on a phone', () => {
  async function openOnAPhone(report: ProgressReport, options: Parameters<typeof open>[1] = {}) {
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: { observe: () => of({ matches: true }) },
    });
    const page = await open(report, options);
    return {
      page,
      inBar: () => [...header(page.el).querySelectorAll('[actions] :is(a, button)')].map(words),
      inMore: async () => {
        await page.click(page.button('common.more'));
        return [...document.querySelectorAll('[mat-menu-item]')].map(words);
      },
    };
  }

  it('keeps "Publish" of a Draft, and has the others in the menu "More"', async () => {
    const { inBar, inMore } = await openOnAPhone(draftReport);
    expect(inBar()).toEqual(['iep.report.publish.open', 'common.more']);
    expect(await inMore()).toEqual(['iep.report.preview.open', 'iep.report.discard.open']);
  });

  it('keeps the way to the letter of a published one', async () => {
    const { inBar, inMore } = await openOnAPhone(publishedForSupervisor);
    expect(inBar()).toEqual(['iep.report.preview.open', 'common.more']);
    expect(await inMore()).toEqual(['iep.report.withdraw.open', 'iep.report.newVersion.open']);
  });

  it('gives the focus to "More" on the way back from the letter, which the menu has then', async () => {
    const { page, inBar } = await openOnAPhone(draftReport, { query: '?view=guardian' });
    expect(inBar()).toEqual(['iep.report.preview.close']);
    const back = header(page.el).querySelector<HTMLElement>('[actions] a')!;
    back.focus();
    await page.click(back);
    expect(inBar()).toEqual(['iep.report.publish.open', 'common.more']);
    expect(document.activeElement).toBe(page.button('common.more'));
  });

  it('needs no menu for who only reads it', async () => {
    const { inBar } = await openOnAPhone(publishedReport, { isSupervisor: false });
    expect(inBar()).toEqual(['iep.report.preview.open']);
  });
});

describe('the focus after the action that opened the dialog is gone', () => {
  const by = { by: sara, at: '2026-06-18T08:00:00Z' };
  const discarded: ProgressReport = {
    ...{ ...draftReport, status: 'Discarded', canEdit: false },
    discarded: { ...by, reason: 'Too early', code: null },
  };
  const withdrawn: ProgressReport = {
    ...{ ...publishedReport, status: 'Withdrawn' },
    withdrawn: { ...by, reason: 'Too early' },
  };

  it.each([
    ['discard', 'phone', draftReport, discarded],
    ['discard', 'desktop', draftReport, discarded],
    ['withdraw', 'phone', publishedForSupervisor, withdrawn],
    ['withdraw', 'desktop', publishedForSupervisor, withdrawn],
  ] as const)(
    'after a %s on a %s is on the button that is left',
    async (act, on, before, after) => {
      TestBed.overrideProvider(BreakpointObserver, {
        useValue: { observe: () => of({ matches: on === 'phone' }) },
      });
      const page = await open(before);
      if (on === 'phone') await page.click(page.button('common.more'));
      const opener = page.button(`iep.report.${act}.open`, document)!;
      opener.focus();
      await page.click(opener);
      await page.write(`${act}-reason`, 'Too early');
      const send = page.button(`iep.report.${act}.send`, dialog()!)!;
      send.focus();
      await page.click(send);
      await page.answer(act, after);
      await dialogGone(page);
      await page.render();
      expect(document.activeElement).toBe(page.link('iep.report.preview.open'));
    },
  );
});

describe('the versions of a report', () => {
  const versions: ProgressReport['versions'] = [
    {
      ...{ id: 'r3', versionNumber: 3, status: 'Published' },
      ...{ publishedAt: '2026-06-22T08:00:00Z', iepReopenedOn: null },
    },
    {
      ...{ id: 'r1', versionNumber: 2, status: 'Replaced' },
      ...{ publishedAt: '2026-06-20T08:00:00Z', iepReopenedOn: '2026-06-21' },
    },
    {
      ...{ id: 'r0', versionNumber: 1, status: 'Replaced' },
      ...{ publishedAt: '2026-06-16T08:00:00Z', iepReopenedOn: null },
    },
  ];

  it('are a closed list, the newest first, and say which one is from before a reopening', async () => {
    const report = { ...publishedReport, kind: 'Final', status: 'Replaced' } as const;
    const { el } = await open({
      ...report,
      versionNumber: 2,
      versions,
      iepReopenedOn: '2026-06-21',
    });
    const list = el.querySelector<HTMLDetailsElement>('details.versions')!;
    expect(list.open).toBe(false);
    expect([...list.querySelectorAll('li')].map(words)).toEqual([
      'iep.reports.version 3 · iep.report.statuses.Published · 22/06/2026',
      'iep.reports.version 2 · iep.report.versions.beforeReopening 21/06/2026 · 20/06/2026',
      'iep.reports.version 1 · iep.report.statuses.Replaced · 16/06/2026',
    ]);
    // The one that is open is no link.
    expect([...list.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/iep/reports/r3',
      '/iep/reports/r0',
    ]);
    // The new one is there, so nothing says that it is still to come.
    expect(words(el.querySelector('.facts app-tag'))).toBe('iep.report.statuses.Replaced');
    expect(el.querySelector('app-reopened-note')).toBeNull();
  });

  it('are not mentioned of a report with one', async () => {
    expect((await open(publishedReport)).el.querySelector('.versions')).toBeNull();
  });
});

describe('a published report is withdrawn', () => {
  const OPEN = 'iep.report.withdraw.open';
  const withdrawn: ProgressReport = {
    ...publishedReport,
    status: 'Withdrawn',
    withdrawn: { reason: 'Wrong results', by: sara, at: '2026-06-18T08:00:00Z' },
    discussionId: 'c1',
  };

  it('with a reason, after it was said what the guardians no longer see', async () => {
    const page = await open(publishedForSupervisor);
    await page.click(page.button(OPEN));
    expect(words(dialog())).toContain('iep.report.withdraw.whatItDoes');
    expect(words(dialog())).not.toContain('iep.report.withdraw.draftGoes');
    const send = () => page.click(page.button('iep.report.withdraw.send', dialog()!));
    await send();
    page.http.expectNone(`${REPORT}/withdraw`);
    expect(words(dialog())).toContain('validation.required');
    await page.write('withdraw-reason', ' Wrong results ');
    await send();
    const sent = await page.answer('withdraw', withdrawn);
    expect(sent.body).toEqual({ reason: 'Wrong results' });
    expect(sent.headers.get('If-Match')).toBe('"8"');
    await dialogGone(page);
    expect(words(page.el.querySelector('.facts app-tag'))).toBe('iep.report.statuses.Withdrawn');
    expect(fact(page.el, 'iep.report.withdrawnBy')).toBe('Sara · 18/06/2026');
    expect(fact(page.el, 'iep.actions.reason')).toBe('Wrong results');
    // What was written about it can still be read.
    expect(page.el.querySelector('.discussion a')!.getAttribute('href')).toBe('/conversations/c1');
    expect(page.button(OPEN)).toBeUndefined();
  });

  it('keeps the focus on its button when no answer came, and is sent again from there', async () => {
    const page = await open(publishedForSupervisor);
    await page.click(page.button(OPEN));
    await page.write('withdraw-reason', 'Wrong results');
    const send = page.button('iep.report.withdraw.send', dialog()!)!;
    send.focus();
    await page.click(send);
    expectFocusWaitsOn('iep.report.withdraw.send');
    await page.click(page.button('iep.report.withdraw.keep', dialog()!));
    expect(dialog()).not.toBeNull();
    page.http
      .expectOne(`${REPORT}/withdraw`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expectFocusOn('iep.report.withdraw.send');
    await page.click(send);
    page.http.expectOne(`${REPORT}/withdraw`);
  });

  it('says that the Draft of an updated version goes with it', async () => {
    const page = await open({ ...publishedForSupervisor, versions: updateDraft.versions });
    await page.click(page.button(OPEN));
    expect(words(dialog())).toContain('iep.report.withdraw.draftGoes');
  });

  it('keeps the reason to copy when a newer version was published meanwhile', async () => {
    const page = await open(publishedForSupervisor);
    await page.click(page.button(OPEN));
    await page.write('withdraw-reason', 'Wrong results');
    await page.click(page.button('iep.report.withdraw.send', dialog()!));
    page.http.expectOne(`${REPORT}/withdraw`).flush(...refused('iep.reports.not_latest_published'));
    await page.render();
    page.http.expectOne(REPORT).flush({ ...publishedReport, status: 'Replaced' });
    await page.render();
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'iep.errors.reports.not_latest_published',
    );
    expect(words(page.el.querySelector('.not-saved'))).toContain('Wrong results');
  });
});

describe('a Final report whose IEP was reopened', () => {
  const older: ProgressReport = {
    ...publishedForSupervisor,
    kind: 'Final',
    allowsNewVersion: false,
    canMakeNewVersion: false,
    iepReopenedOn: '2026-06-21',
    iepReopeningReason: 'Completed by mistake',
    newFinalReportComes: true,
  };

  it('can be updated again once the IEP ended without a new one, and says of none to come', async () => {
    const may = { allowsNewVersion: true, canMakeNewVersion: true };
    const over = { ...older, ...may, newFinalReportComes: false };
    const { el, button } = await open(over);
    expect(words(el.querySelector('app-reopened-note'))).toBe(
      'iep.report.reopened.note 21/06/2026 iep.report.reopened.reason Completed by mistake',
    );
    expect(button('iep.report.newVersion.open')).toBeDefined();
    TestBed.resetTestingModule();
    const preview = await open(over, { query: '?view=guardian' });
    expect(words(preview.el.querySelector('app-reopened-note'))).toBe(
      'iep.report.reopened.note 21/06/2026',
    );
  });

  it('has the note on top, with the reason for the staff', async () => {
    const { el, button } = await open(older);
    expect(words(el.querySelector('app-reopened-note'))).toBe(
      'iep.report.reopened.note 21/06/2026 iep.report.reopened.newOneComes iep.report.reopened.reason Completed by mistake',
    );
    expect(button('iep.report.newVersion.open')).toBeUndefined();
    expect(button('iep.report.withdraw.open')).toBeDefined();
  });

  it('has it without the reason on what the guardians see', async () => {
    const { el } = await open(older, { query: '?view=guardian' });
    const notes = [...el.querySelectorAll('app-reopened-note')];
    expect(notes.map(words)).toEqual([
      'iep.report.reopened.note 21/06/2026 iep.report.reopened.newOneComes',
    ]);
    expect(notes[0].closest('app-report-letter')).not.toBeNull();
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
