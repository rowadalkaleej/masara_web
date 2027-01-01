import { canBePressed, expectFocusWaitsOn } from '@shared/testing';
import { ProgressReport } from './data-access/report-models';
import { API, CONFLICT, openIep } from './testing/open-iep';
import { arrivedAt } from './testing/page-actions';
import {
  draftReport,
  fileRemoval,
  information,
  publishedForSupervisor,
  publishedReport,
  updateDraft,
  waiting,
} from './testing/report-data';
import { words } from './testing/words';

const REPORT = `${API}/reports/r1`;
const SCOPE = '/api/v1/identity/me/special-education-scope';
const MASTER = `${API}/ieps/i1/objectives/o4/master`;
const ACCEPT = `${API}/sessions/x2/changes/c1/accept`;
const REMOVE = `${API}/sessions/x3/file-removals/m1/accept`;
const D = 'iep.report.decisions';
const refused = (code: string) => [{ code }, { status: 409, statusText: 'Conflict' }] as const;
const OK = {};

const draft: ProgressReport = { ...draftReport, decisions: waiting, information };
const published: ProgressReport = {
  ...publishedForSupervisor,
  dataChanged: true,
  decisions: waiting,
  information,
};
const forReader: ProgressReport = {
  ...publishedReport,
  dataChanged: true,
  decisions: waiting,
  information,
};

async function open(report: ProgressReport, isSupervisor = true) {
  const page = await openIep('/iep/reports/r1');
  page.http.expectOne(SCOPE).flush({ isHeadSupervisor: isSupervisor, supervisorBranches: [] });
  page.http.expectOne(REPORT).flush(report);
  await page.render();
  const card = () => page.el.querySelector<HTMLElement>('app-report-decisions')!;
  return {
    ...page,
    card,
    lines: () => [...card().querySelectorAll('li.decision')].map((li) => words(li)),
    alert: () => words(card().querySelector('[role=alert]')),
    /** The report as it is after the decision. */
    readAgain: async (next: ProgressReport) => {
      page.http.expectOne(REPORT).flush(next);
      await page.render();
    },
    write: async (id: string, text: string) => {
      const field = document.querySelector<HTMLTextAreaElement>(`#${id}`)!;
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await page.render();
    },
  };
}

describe('the staff view of a report', () => {
  it('has the decisions first, then what is for information, the message, the objectives and the facts', async () => {
    const { el } = await open(draft);
    const titles = [...el.querySelectorAll('.card-title, summary.title')].map(words);
    expect(titles).toEqual([
      `${D}.title`,
      'iep.report.information.title 4',
      'iep.report.message.title',
      'iep.report.objectives',
      'iep.report.facts',
    ]);
    // Where it stands is read before all of it.
    const standing = el.querySelector('.standing')!;
    expect(words(standing)).toBe('iep.report.statuses.Draft 15/03/2026 – 15/06/2026');
    expect(
      standing.compareDocumentPosition(el.querySelector('app-report-decisions')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('marks the internal note as one for the team, beside the comment to the guardian', async () => {
    const { el } = await open(draft);
    const [names] = el.querySelectorAll('.objective');
    expect(words(names.querySelector('app-tag'))).toBe('iep.report.note.title');
    expect(words(names)).toContain('iep.report.comment.title Name them in the story too');
  });

  it('confirms a mastery after a question, and the line is gone while what is typed stays', async () => {
    const page = await open(draft);
    await page.click(
      page.button('iep.report.comment.add', page.el.querySelectorAll('.objective')[3]),
    );
    await page.write('report-comment-o4', 'Half a sentence');
    expect(page.lines()[0]).toContain('Starts a task');

    page.confirms.answer = false;
    await page.click(page.button('iep.actions.confirm.open', page.card()));
    page.http.expectNone(MASTER);
    expect(page.asked.at(-1)!.params).toMatchObject({ name: 'Starts a task' });

    page.confirms.answer = true;
    await page.click(page.button('iep.actions.confirm.open', page.card()));
    const sent = page.http.expectOne(MASTER);
    expect(sent.request.body).toEqual({ reason: null });
    expect(sent.request.headers.get('If-Match')).toBe('"31"');
    sent.flush(OK);
    await page.render();
    await page.readAgain({ ...draft, decisions: { ...waiting, mastery: [], iepVersion: 32 } });

    expect(page.lines()).toHaveLength(1);
    expect(document.activeElement).toBe(page.card().querySelector('h2'));
    expect(document.querySelector<HTMLTextAreaElement>('#report-comment-o4')!.value).toBe(
      'Half a sentence',
    );
  });

  it('says what a proposed change changes, and accepts it in place', async () => {
    const page = await open({ ...draft, decisions: { ...waiting, mastery: [] } });
    const [line] = page.lines();
    expect(line).toContain('Speech · iep.sessions.numberAlone 2');
    expect(line).toContain('Names animals');
    expect(line).toContain('iep.record.change.before 5 / 10 iep.record.change.after 8 / 10');
    expect(line).toContain('Typed the wrong number');
    // Rejecting it stays where it is. The link says of which session it is, also to who hears it alone.
    const link = page.link(`${D}.toSession`, page.card())!;
    expect(link.getAttribute('href')).toBe('/iep/sessions/x2');
    expect(words(link)).toBe(`${D}.toSession Speech · iep.sessions.numberAlone 2`);

    page.button(`${D}.accept`, page.card())!.focus();
    await page.click(page.button(`${D}.accept`, page.card()));
    const sent = page.http.expectOne(ACCEPT);
    expect(sent.request.headers.get('If-Match')).toBe('"12"');
    // Nothing is sent a second time while it is on its way, and once it is decided it is off the page.
    expectFocusWaitsOn(`${D}.accept`);
    sent.flush(OK);
    await page.render();
    expect(page.lines()).toEqual([]);
    await page.readAgain({ ...draft, decisions: { ...waiting, mastery: [], sessionChanges: [] } });

    expect(page.lines()).toEqual([]);
    expect(words(page.card())).toContain(`${D}.none`);
  });

  it('shows a proposal to remove a file, and removes it after the question of the session page', async () => {
    const removal = { ...waiting, mastery: [], sessionChanges: [], fileRemovals: [fileRemoval] };
    const page = await open({ ...draft, decisions: removal });
    const [line] = page.lines();
    // The session has no held date yet.
    expect(line).toContain('Speech · iep.sessions.numberAlone 3 · 13/05/2026');
    expect(line).toContain('park.jpg iep.record.files.kinds.Photo');
    expect(line).toContain('Another child is in it');
    const link = page.link(`${D}.toFile`, page.card())!;
    expect(link.getAttribute('href')).toBe('/iep/sessions/x3');

    page.confirms.answer = false;
    await page.click(page.button('iep.record.files.accept', page.card()));
    page.http.expectNone(REMOVE);
    expect(page.asked.at(-1)).toMatchObject({
      messageKey: 'iep.record.files.confirmAccept.message',
      params: { name: 'park.jpg' },
      danger: true,
    });
    page.confirms.answer = true;
    await page.click(page.button('iep.record.files.accept', page.card()));
    page.http.expectOne(REMOVE).flush(OK);
    await page.render();
    await page.readAgain({ ...draft, decisions: { ...removal, fileRemovals: [] } });
    expect(page.lines()).toEqual([]);
  });

  it('says so when a file is not removed because the service does not answer', async () => {
    const decisions = { ...waiting, fileRemovals: [fileRemoval] };
    const page = await open({ ...draft, decisions });
    await page.click(page.button('iep.record.files.accept', page.card()));
    page.http.expectOne(REMOVE).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.readAgain({ ...draft, decisions });
    expect(page.alert()).toBe('errors.unavailable');
    expect(page.lines()).toHaveLength(3);
  });

  it.each([
    ['somebody else was faster', CONFLICT, `${D}.conflict`],
    [
      'the rule is no longer met',
      refused('iep.objectives.mastery_reason_needed'),
      `${D}.ruleNotMet`,
    ],
    [
      'the objective cannot change any more',
      refused('iep.objectives.read_only'),
      'iep.errors.objectives.read_only',
    ],
  ])('says why nothing was decided when %s, and reads the report again', async (_, answer, key) => {
    const page = await open(draft);
    await page.click(page.button('iep.actions.confirm.open', page.card()));
    page.http.expectOne(MASTER).flush(...answer);
    await page.render();
    await page.readAgain({ ...draft, decisions: { ...waiting, mastery: [] } });
    expect(page.alert()).toBe(key);
    expect(page.lines()).toHaveLength(1);
    // The line that had the focus is gone.
    expect(document.activeElement).toBe(page.card().querySelector('h2'));
  });

  it('does not offer again what was decided when the report cannot be read, and says that it is saved', async () => {
    const page = await open(draft);
    await page.click(page.button(`${D}.accept`, page.card()));
    page.http.expectOne(ACCEPT).flush(OK);
    await page.render();
    page.http.expectOne(REPORT).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe(`${D}.notRead`);
    expect(page.button(`${D}.accept`, page.card())).toBeUndefined();
    // What nobody decided on yet can still be decided.
    expect(page.lines()).toHaveLength(1);
    expect(canBePressed(page.button('iep.actions.confirm.open', page.card())!)).toBe(true);
  });

  it('has the updated version as a decision, and opens its Draft', async () => {
    const page = await open(published);
    expect(page.lines()).toHaveLength(3);
    expect(page.lines()[0]).toContain('iep.report.dataChanged.title');
    await page.click(page.button('iep.report.newVersion.open', page.card()));
    page.http
      .expectOne(`${REPORT}/new-version`)
      .flush(updateDraft, { status: 201, statusText: 'Created' });
    await arrivedAt(page, '/iep/reports/r2');
  });

  it.each([
    ['a Supervisor', published, true],
    ['another reader', forReader, false],
  ])(
    'tells %s that the data changed also when no version can be made now, and calls it no decision',
    async (_, report, isSupervisor) => {
      const page = await open(
        {
          ...report,
          allowsNewVersion: false,
          canMakeNewVersion: false,
          decisions: { ...waiting, mastery: [], sessionChanges: [] },
        },
        isSupervisor,
      );
      expect(words(page.el.querySelector('.alert.data-changed'))).toContain(
        'iep.report.dataChanged.title',
      );
      expect(page.lines()).toEqual([]);
      expect(words(page.card())).not.toContain(`${D}.waiting`);
    },
  );

  it('shows the other readers what waits, without a button', async () => {
    const page = await open(forReader, false);
    expect(words(page.card().querySelector('h2'))).toBe(`${D}.waiting`);
    expect(page.lines()).toHaveLength(3);
    expect(page.el.querySelectorAll('button')).toHaveLength(0);
    expect(page.el.querySelector('app-report-information')).not.toBeNull();
  });

  it('has none of it for a reader when nothing waits and there is nothing to know', async () => {
    const page = await open(publishedReport, false);
    expect(page.card().textContent!.trim()).toBe('');
    expect(page.el.querySelector('app-report-information details')).toBeNull();
  });

  it('has none of it on a report that is out of use', async () => {
    const page = await open({
      ...published,
      status: 'Replaced',
      dataChanged: false,
      canDecide: false,
      decisions: null,
      information: null,
    });
    expect(page.card().textContent!.trim()).toBe('');
    expect(page.el.querySelector('app-report-information')).toBeNull();
  });
});

describe('what is for information', () => {
  it('is closed at first, and each line leads to its page', async () => {
    const { el } = await open(draft);
    const details = el.querySelector<HTMLDetailsElement>('app-report-information details')!;
    expect(details.open).toBe(false);
    expect(
      [...details.querySelectorAll('li')].map((li) => [
        words(li),
        li.querySelector('a')!.getAttribute('href'),
      ]),
    ).toEqual([
      [
        'Names animals iep.report.information.flags.NoImprovement 10/06/2026',
        '/iep/ieps/i1#objective-o1',
      ],
      [
        'Speech · iep.sessions.numberAlone 5 iep.report.information.planned 02/06/2026 · iep.report.information.sessions.Draft',
        '/iep/sessions/x5',
      ],
      [
        'Speech · iep.sessions.numberAlone 6 03/06/2026 · iep.report.information.sessions.Incomplete · iep.sessions.marks.enteredLate',
        '/iep/sessions/x6',
      ],
      [
        'Speech · iep.sessions.numberAlone 7 04/06/2026 · iep.sessions.marks.enteredLate',
        '/iep/sessions/x7',
      ],
    ]);
  });
});
