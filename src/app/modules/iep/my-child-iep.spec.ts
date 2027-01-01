import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { GuardianSession } from './data-access/guardian-models';
import { GuardianSessionFile } from './data-access/session-file-models';
import { IEP_MY_CHILD_CARDS } from './iep.extensions';
import {
  MY_IEPS,
  childIep,
  childIeps,
  childObjective,
  firstTerm,
  fullChildIep,
  openMyIep,
  secondTerm,
} from './testing/open-my-iep';

const T = 'iep.myIep';
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const terms = [secondTerm, firstTerm];

/** The pages above this one, as its header names them. */
const pagesAbove = (el: Element) =>
  [...el.querySelectorAll('app-page-header nav a')].map((a) => [
    a.textContent!.trim(),
    a.getAttribute('href'),
  ]);

describe("a guardian's page of their child's IEP", () => {
  it('has where the child is and what matters to the family first, then the goals, and the help after them', async () => {
    const page = await openMyIep();
    await page.answer(childIeps);
    const titles = [...page.el.querySelectorAll('h2')].map(words);
    expect(titles).toEqual([
      `${T}.presentLevel.title`,
      `${T}.familyPriorities`,
      `${T}.goals.title`,
      `${T}.services.title`,
      `${T}.placement.title`,
    ]);
    const goals = page.el.querySelector('.goals')!;
    expect(words(goals.querySelector('h3'))).toBe('Communication');
    expect(words(goals.querySelector('h4'))).toBe('Reads ten words');
    expect(words(goals)).toContain('From cards');
    expect(words(goals)).toContain('Without help');
    expect(words(page.el.querySelector('.services'))).toContain('Mona');
    expect(words(page.el.querySelector('.placement'))).toContain(`${T}.placement.ResourceRoom`);
  });

  it('has the strengths and the needs by domain, without a label for what is not there', async () => {
    const page = await openMyIep();
    await page.answer(childIeps);
    const level = page.el.querySelector('.present-level')!;
    expect([...level.querySelectorAll('h3')].map(words)).toEqual(['Communication', 'Motor']);
    expect([...level.querySelectorAll('h4, p')].map(words)).toEqual([
      `${T}.presentLevel.strengths`,
      'Makes eye contact',
      `${T}.presentLevel.needs`,
      'Needs more words',
      `${T}.presentLevel.needs`,
      'Needs balance',
    ]);
    expect(words(page.el.querySelector('.family-priorities'))).toContain('Asks for water');
  });

  it("has the child's own views before the goals, only when they are in the answer", async () => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ieps: [fullChildIep] });
    const titles = [...page.el.querySelectorAll('h2')].map(words);
    expect(titles.slice(0, 4)).toEqual([
      `${T}.presentLevel.title`,
      `${T}.familyPriorities`,
      `${T}.studentViews`,
      `${T}.goals.title`,
    ]);
    expect(words(page.el.querySelector('.student-views'))).toContain('I like to draw');
    TestBed.resetTestingModule();

    const without = await openMyIep();
    await without.answer(childIeps);
    expect(without.el.querySelector('.student-views')).toBeNull();
  });

  it.each([
    { presentLevel: childIep.presentLevel },
    { familyPriorities: 'Asks for water' },
    { studentViews: 'I like to draw' },
  ])('has something to read when that is all there is: %o', async (part) => {
    const page = await openMyIep();
    const { id, status, startDate, endDate, endedOn } = childIep;
    await page.answer({
      ...childIeps,
      ieps: [{ id, status, startDate, endDate, endedOn, ...part }],
    });
    expect(page.el.textContent).not.toContain(`${T}.nothingInIt`);
    expect(page.el.querySelectorAll('h2')).toHaveLength(1);
  });

  it('says the status of an objective in words with an icon', async () => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ieps: [fullChildIep] });
    const statuses = [...page.el.querySelectorAll('app-my-objective .status')];
    expect(statuses.map(words)).toEqual(
      ['InProgress', 'NotStarted', 'Mastered', 'Stopped'].map((s) => `${T}.objective.now.${s}`),
    );
    for (const status of statuses) expect(status.querySelector('mat-icon')).not.toBeNull();
  });

  it('has the status in a label of its own, and not as coloured text', async () => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ieps: [fullChildIep] });
    const labels = [...page.el.querySelectorAll('app-my-objective .status app-tag .tag')];
    expect(labels.map((label) => label.className)).toEqual(
      ['neutral', 'neutral', 'success', 'neutral'].map((tone) => `tag tag-${tone}`),
    );
  });

  describe('the progress', () => {
    const plain = (el: Element) => words(el)!.replace(/[\u2066-\u2069]/g, '');
    const card = (el: HTMLElement) => el.querySelector<HTMLElement>('app-my-progress')!;
    const objectives = (el: HTMLElement) =>
      [...card(el).querySelectorAll<HTMLElement>('.objective')].map((o) =>
        [...o.querySelectorAll('h4, p')].map(plain).join(' | '),
      );

    it('says of each objective its status, how far it is and always the latest result', async () => {
      const page = await openMyIep();
      await page.answer({ ...childIeps, ieps: [fullChildIep] });
      const now = `${T}.objective.now`;
      const [far, latest] = [`${T}.progress.percent`, `${T}.progress.latest`];
      expect(objectives(page.el)).toEqual([
        `Reads ten words | ${now}.InProgress | ${far} ${latest}`,
        `Names animals | ${now}.Mastered | ${latest}`,
        `Greets by itself | ${now}.InProgress | ${far} ${latest}`,
        `Waits for a turn | ${now}.NotStarted`,
      ]);
    });

    it('has the average of the IEP and of a goal, but no figure before a result', async () => {
      const page = await openMyIep();
      await page.answer({ ...childIeps, ieps: [fullChildIep] });
      const lines = [...card(page.el).querySelectorAll('.average')].map(plain);
      const line = `${T}.progress.average ${T}.progress.learned`;
      // Of the IEP and of the first goal. Nothing of the second one has begun.
      expect(lines).toEqual([line, line]);
      expect(card(page.el).querySelectorAll('h3')).toHaveLength(2);
    });

    it('says of a goal that the child has reached it', async () => {
      const [first, ...rest] = fullChildIep.progress!.goals;
      const goals = [{ ...first, isMastered: true }, ...rest];
      const page = await openMyIep();
      await page.answer({
        ...childIeps,
        ieps: [{ ...fullChildIep, progress: { ...fullChildIep.progress!, goals } }],
      });
      const marks = [...card(page.el).querySelectorAll('.goal-mark')].map(plain);
      expect(marks).toEqual([`${T}.progress.goalReached`]);
    });

    it('is not on the page while the part is off, or has no objective', async () => {
      const off = await openMyIep();
      await off.answer(childIeps);
      expect(card(off.el)).toBeNull();
      TestBed.resetTestingModule();

      const page = await openMyIep();
      const { id, status, startDate, endDate, endedOn } = childIep;
      const progress = { percent: null, mastered: 0, of: 0, goals: [] };
      await page.answer({
        ...childIeps,
        ieps: [{ id, status, startDate, endDate, endedOn, progress }],
      });
      expect(card(page.el)).toBeNull();
      await page.answerSessions([]);
      expect(page.el.textContent).toContain(`${T}.nothingInIt`);
    });

    it('explains a score when the goals are not there to do so', async () => {
      const page = await openMyIep();
      await page.answer({
        ...childIeps,
        ieps: [{ ...fullChildIep, goalsAndObjectives: undefined }],
      });
      expect(card(page.el).textContent).toContain(`${T}.goals.rating`);
    });
  });

  it('leaves out the baseline and the target that are not known, and whatever is empty', async () => {
    const page = await openMyIep();
    const unknown = { ...childObjective, baseline: null, baselineOn: null, target: null };
    await page.answer({
      ...childIeps,
      ieps: [
        {
          ...childIep,
          presentLevel: [],
          familyPriorities: '',
          goalsAndObjectives: [{ ...childIep.goalsAndObjectives![0], objectives: [unknown] }],
          services: [],
          supportServices: [],
          accommodations: [],
        },
      ],
    });
    expect(page.el.textContent).not.toContain(`${T}.measure`);
    expect(page.el.textContent).not.toContain(`${T}.goals.rating`);
    expect(page.el.textContent).not.toContain('—');
    expect(page.el.querySelectorAll('h2')).toHaveLength(2);
  });

  it('has every other part that the answer has', async () => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ieps: [fullChildIep] });
    for (const [part, texts] of Object.entries({
      family: ['Reads ten words', 'Read together', 'Praise him', 'By phone', 'Every week'],
      support: ['Social support', 'Joins in play', 'A meeting every week', 'Hope centre'],
      accommodations: ['Longer time', 'Ten minutes', 'Front seat'],
      placement: ['6', 'Art'],
      transition: ['Visit the school', 'Meet the teacher', `${T}.transition.done`],
      behaviour: ['Leaves his seat', 'Modelling', 'Asks for a break', 'Stay calm'],
      medical: ['Has asthma', 'Inhaler 2 puffs'],
    })) {
      for (const text of texts) {
        expect(words(page.el.querySelector(`app-my-iep-view .${part}`))).toContain(text);
      }
    }
  });

  it('has nothing to press but the way back while there is one term', async () => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ieps: [fullChildIep] });
    expect(page.el.querySelectorAll('button, input, form')).toHaveLength(0);
    expect([...page.el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/my-children',
      '/my-children/s1',
    ]);
  });

  it('stands under the page of the child, by name once the name is read', async () => {
    const page = await openMyIep();
    expect(pagesAbove(page.el)).toEqual([
      ['nav.myChildren', '/my-children'],
      ['layout.childPage', '/my-children/s1'],
    ]);
    await page.answer(childIeps);
    expect(pagesAbove(page.el)).toEqual([
      ['nav.myChildren', '/my-children'],
      ['Reem', '/my-children/s1'],
    ]);
  });

  it('names no part without anything to show, and is calm when that is all there is', async () => {
    const page = await openMyIep();
    const { id, status, startDate, endDate, endedOn } = childIep;
    await page.answer({ ...childIeps, ieps: [{ id, status, startDate, endDate, endedOn }] });
    // Not before it is known that there is no session to read either.
    expect(page.el.textContent).not.toContain(`${T}.nothingInIt`);
    await page.answerSessions([]);
    expect(page.el.textContent).toContain(`${T}.nothingInIt`);
    expect(page.el.querySelectorAll('h2')).toHaveLength(0);
  });

  it.each([
    { terms: [], termId: null },
    { terms: [secondTerm], termId: 't2' },
  ])('is one calm sentence without an IEP', async (answer) => {
    const page = await openMyIep();
    await page.answer({ ...childIeps, ...answer, ieps: [] });
    expect(words(page.el.querySelector('[role=status]'))).toBe(`${T}.empty`);
    expect(page.el.querySelector('[role=alert]')).toBeNull();
    expect(page.el.querySelector('app-my-iep-view')).toBeNull();
  });

  it.each(['Completed', 'Cancelled'] as const)(
    'says of a %s IEP what it is, and nothing is still to come',
    async (status) => {
      const page = await openMyIep();
      const ended = { ...fullChildIep, status, endedOn: '2026-05-20' };
      await page.answer({ ...childIeps, ieps: [ended] });
      expect(words(page.el.querySelector('.standing'))).toBe(`${T}.standing.${status}`);
      expect(page.el.textContent).toContain(`${T}.objective.ended.InProgress`);
      expect(page.el.textContent).toContain(`${T}.transition.notDone`);
      expect(page.el.textContent).not.toMatch(/objective\.now|transition\.toDo/);
    },
  );

  it('folds all but the newest of several IEPs of a term', async () => {
    const page = await openMyIep();
    const cancelled = {
      ...childIep,
      id: 'i0',
      status: 'Cancelled',
      endedOn: '2026-03-10',
    } as const;
    await page.answer({ ...childIeps, ieps: [childIep, cancelled] });
    const folds = [...page.el.querySelectorAll('details')];
    expect(folds.map((d) => d.open)).toEqual([true, false]);
    expect(words(folds[1].querySelector('summary'))).toContain('iep.statuses.Cancelled');
  });

  describe('the sessions', () => {
    const NONE = { score: null, quantity: null, correct: null, attempts: null, helpGiven: null };
    const objective = { ar: null, en: 'Asks with two words' };
    const service = { ar: 'علاج النطق', en: 'Speech therapy' };
    const held: GuardianSession = {
      ...{ service, status: 'Complete', heldDate: '2026-04-06', actualMinutes: 45 },
      heldBy: { fullName: 'منى', fullNameEn: 'Mona' },
      sessionNote: 'Went well',
      files: [],
      results: [
        { ...NONE, objective, measurementType: 'Rating', unit: null, score: 7 },
        {
          ...{ ...NONE, objective, measurementType: 'Quantity', quantity: 3 },
          ...{ unit: { ar: 'مرات', en: 'times' }, helpGiven: 'Verbal' },
        },
        {
          ...{ ...NONE, objective, measurementType: 'PercentCorrect', unit: null },
          ...{ correct: 7, attempts: 10 },
        },
      ],
    };
    const missed: GuardianSession = {
      ...{ service, status: 'NotHeld', plannedDate: '2026-04-01', notHeldReason: 'StaffAbsent' },
    };
    const card = (el: HTMLElement) => el.querySelector<HTMLElement>('.sessions')!;
    const rows = (el: HTMLElement) => [...card(el).querySelectorAll(':scope > ul > li')];

    it('say the day, who held it, the minutes, the results in plain words and the note', async () => {
      const page = await openMyIep();
      await page.answer(childIeps);
      expect(await page.answerSessions([held, missed])).toBe('termId=t2&page=1&pageSize=20');
      const [first, second] = rows(page.el).map(words);
      for (const text of [
        '06/04/2026',
        'Speech therapy',
        `${T}.sessions.held`,
        `${T}.measure.Rating`,
        `\u20683\u2069 \u2068times\u2069 ${T}.sessions.help.Verbal`,
        `${T}.sessions.correct`,
        `${T}.sessions.note Went well`,
      ])
        expect(first).toContain(text);
      // Each text is in a block of the page's direction, so one in the other language starts at the same edge.
      const inBlocks = [...card(page.el).querySelectorAll('bdi')].map((b) =>
        b.parentElement!.closest(':not(app-sentence)')!,
      );
      expect(new Set(inBlocks.map((block) => block.tagName))).toEqual(new Set(['P']));
      expect(second).toContain('01/04/2026');
      expect(second).toContain(`${T}.sessions.notHeld.StaffAbsent`);
    });

    it('have the files that the school shows, each downloaded only when the guardian asks', async () => {
      const page = await openMyIep();
      await page.answer(childIeps);
      const file: GuardianSessionFile = {
        ...{ id: 'f1', kind: 'Video', fileName: 'swing.mov' },
        ...{ contentType: 'video/quicktime', sizeBytes: 2048 },
      };
      await page.answerSessions([{ ...held, files: [file] }, held]);
      const [first, second] = rows(page.el);
      expect(words(first)).toContain(`${T}.sessions.files`);
      expect(words(first)).toContain('iep.record.files.kinds.Video');
      expect(words(second)).not.toContain(`${T}.sessions.files`);
      const url = `${MY_IEPS}/i1/session-files/f1`;
      page.http.expectNone(url);

      first.querySelector<HTMLElement>('app-stored-file button')!.click();
      page.http.expectOne(url).flush(new Blob(), { status: 404, statusText: 'Gone' });
      await page.render();

      expect(first.querySelector('[role=alert]')).not.toBeNull();
      // Who opened it is for Supervisors.
      expect(first.querySelectorAll('app-stored-file button')).toHaveLength(1);
    });

    it('take the focus when the message about a new file leads to them', async () => {
      const page = await openMyIep('#sessions');
      await page.answer(childIeps);
      await page.answerSessions([held]);
      expect(document.activeElement).toBe(card(page.el).querySelector('h2'));
    });

    it('are not on the page at all when there is none, and nothing says so', async () => {
      const page = await openMyIep();
      await page.answer(childIeps);
      await page.answerSessions([]);
      expect(words(page.el.querySelector('app-my-iep-sessions'))).toBe('');
      expect(page.el.textContent).not.toContain(`${T}.sessions`);
      expect(page.el.textContent).not.toContain(`${T}.nothingInIt`);
    });

    it('come a page at a time', async () => {
      const page = await openMyIep();
      await page.answer(childIeps);
      await page.answerSessions([held], 2);
      const more = () =>
        [...page.el.querySelectorAll('button')].find((b) => words(b) === `${T}.sessions.more`);
      more()!.click();
      await page.render();
      expect(await page.answerSessions([missed], 2)).toBe('termId=t2&page=2&pageSize=20');
      expect(rows(page.el)).toHaveLength(2);
      expect(more()).toBeUndefined();
    });

    it('of a folded IEP are asked for once it is opened', async () => {
      const page = await openMyIep();
      const older = { ...childIep, id: 'i0', status: 'Completed', endedOn: '2026-03-10' } as const;
      await page.answer({ ...childIeps, ieps: [childIep, older] });
      await page.answerSessions([]);
      page.http.expectNone((r) => r.url === `${MY_IEPS}/i0/sessions`);
      const fold = page.el.querySelectorAll('details')[1];
      fold.open = true;
      fold.dispatchEvent(new Event('toggle'));
      await page.render();
      await page.answerSessions([held], 1, 'i0');
      expect(fold.querySelector('.sessions')).not.toBeNull();
    });
  });

  describe('the terms', () => {
    const links = (el: HTMLElement) => [...el.querySelectorAll<HTMLAnchorElement>('.terms a')];

    it('are a choice of links that puts the term in the address, and Back works', async () => {
      const page = await openMyIep();
      await page.answer({ ...childIeps, terms });
      const [now, earlier] = links(page.el);
      expect(words(now)).toContain('Second term');
      expect(now.getAttribute('aria-current')).toBe('true');
      expect(now.getAttribute('href')).toBe('/my-children/s1/iep');
      expect(page.el.textContent).not.toContain(`${T}.asItIsNow`);

      earlier.click();
      await page.render();
      expect(page.router.url).toBe('/my-children/s1/iep?term=t1');
      // The choice stays in place, and the focus with it.
      expect(links(page.el)[1]).toBe(earlier);
      await page.answer({ ...childIeps, terms, termId: 't1' }, 't1');
      expect(links(page.el).map((a) => a.getAttribute('aria-current'))).toEqual([null, 'true']);
      expect(words(page.el.querySelector('[role=status]'))).toBe(`${T}.asItIsNow`);

      now.click();
      await page.render();
      await page.answer({ ...childIeps, terms });
      expect(page.el.textContent).not.toContain(`${T}.asItIsNow`);
    });

    it('open from the address', async () => {
      const page = await openMyIep('?term=t1');
      await page.answer({ ...childIeps, terms, termId: 't1' }, 't1');
      expect(words(page.el.querySelector('nav [aria-current]'))).toBe('First term');
    });

    it('say when one has no IEP', async () => {
      const page = await openMyIep();
      await page.answer({ ...childIeps, terms, ieps: [] });
      expect(words(page.el.querySelector('[role=status]'))).toBe(`${T}.emptyTerm`);
      expect(links(page.el)).toHaveLength(2);
    });

    it.each([
      { status: 404, code: 'iep.guardian_terms.not_found' },
      { status: 400, code: 'validation.failed' },
    ])('lead back to the current one when the address has another ($status)', async (refusal) => {
      const page = await openMyIep('?term=nope');
      page.http
        .expectOne((r) => r.url === MY_IEPS)
        .flush({ code: refusal.code }, { status: refusal.status, statusText: 'No' });
      await page.render();
      expect(words(page.el.querySelector('[role=alert]'))).toBe(
        'iep.errors.guardian_terms.not_found',
      );
      [...page.el.querySelectorAll('a')].find((a) => a.textContent!.includes('toCurrent'))!.click();
      await page.render();
      await page.answer(childIeps);
      expect(page.router.url).toBe('/my-children/s1/iep');
      expect(page.el.querySelector('.goals')).not.toBeNull();
    });
  });

  it('is refused for a student who is not their child', async () => {
    const page = await openMyIep();
    page.http
      .expectOne(MY_IEPS)
      .flush({ code: 'iep.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]'))).toBe(`${T}.notFound`);
    expect(page.el.querySelectorAll('.card')).toHaveLength(0);
  });

  it('says once that it loads', async () => {
    const page = await openMyIep();
    const says = [...page.el.querySelectorAll('[role=status]')].filter((s) =>
      words(s)!.includes('common.loading'),
    );
    expect(says).toHaveLength(1);
  });

  it('can be tried again when it could not be loaded', async () => {
    const page = await openMyIep();
    page.http.expectOne(MY_IEPS).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await page.render();
    await page.answer(childIeps);
    expect(page.el.querySelector('.goals')).not.toBeNull();
  });
});

it("is linked from the child's page", async () => {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [provideRouter([])],
  });
  const fixture = TestBed.createComponent(await IEP_MY_CHILD_CARDS[0].load());
  fixture.componentRef.setInput('studentId', 's1');
  fixture.detectChanges();
  const link = (fixture.nativeElement as HTMLElement).querySelector('a')!;
  expect(link.getAttribute('href')).toBe('/my-children/s1/iep');
});
