import { HttpRequest } from '@angular/common/http';
import { BranchOverview, OverviewReason, OverviewStudent } from './data-access/overview-models';
import { API, CONFLICT, openIep } from './testing/open-iep';
import { words } from './testing/words';

const OVERVIEW = `${API}/overview`;
const NOTHING_WAITS = `${OVERVIEW}/nothing-waits`;
const student = (id: string, name: string) => ({
  ...{ id, studentNumber: `RA-${id}`, fullNameAr: name, fullNameEn: name },
});
const reason = (kind: OverviewReason['kind'], rest: Partial<OverviewReason> = {}) => ({
  ...{ kind, waitingDays: 3, subjectId: 'x1', iepId: 'i1', objective: null },
  ...rest,
});
const [reem, omar, huda] = [student('s1', 'Reem'), student('s2', 'Omar'), student('s3', 'Huda')];
const met = reason('RuleMet', { subjectId: 'o1', objective: { ar: null, en: 'Looks up' } });

const riyadh = (rest: Partial<BranchOverview> = {}): BranchOverview => ({
  ...{ branchId: 'b1', branchNameAr: 'الرياض', branchNameEn: 'Riyadh', canDecide: true },
  ...{ waitingForDecision: 1, worthALook: 1, nothingWaits: 0, weekToApprove: null },
  kinds: [
    { kind: 'Mastery', students: 1 },
    { kind: 'Sessions', students: 1 },
  ],
  decisions: [{ student: reem, reason: met }],
  looks: [{ student: omar, reason: reason('SessionLeftOpen', { waitingDays: 0 }) }],
  ...rest,
});
const ofReem = (rest: Partial<OverviewStudent> = {}): OverviewStudent => ({
  ...{ student: reem, branchId: 'b1', canDecide: true, looks: [] },
  decisions: [met, reason('ReportToPublish', { subjectId: 'r1' })],
  iep: {
    ...{ id: 'i1', status: 'Active', sessionsHeld: 12, sessions: 40, openFlags: 2 },
    ...{ endedHow: null, endedOn: null, progress: { percent: 62.5, mastered: 3, of: 5 } },
  },
  report: { status: 'ToPublish', publishedOn: null },
  ...rest,
});

const ofOverview = (kind: string | null) => (r: HttpRequest<unknown>) =>
  r.url === OVERVIEW && r.params.get('branchId') === 'b1' && r.params.get('kind') === kind;

async function open(overview: BranchOverview = riyadh()) {
  const page = await openIep('/iep/overview/b1');
  const answer = async (now: BranchOverview, kind: string | null = null) => {
    page.http.expectOne(ofOverview(kind)).flush(now);
    await page.render();
  };
  await answer(overview);
  const rows = (root: ParentNode = page.el) => [
    ...root.querySelectorAll<HTMLElement>('app-overview-row'),
  ];
  return {
    ...page,
    answer,
    rows,
    row: (name: string) => page.button(name)!.closest('app-overview-row')!,
  };
}
type Opened = Awaited<ReturnType<typeof open>>;

async function openRow(page: Opened, name: string, answer: OverviewStudent) {
  await page.click(page.button(name));
  page.http.expectOne(`${OVERVIEW}/students/${answer.student.id}`).flush(answer);
  await page.render();
  return page.row(name).querySelector('app-overview-student')!;
}

describe('the overview of a branch', () => {
  it('stands under the home page', async () => {
    const page = await open();
    const above = page.el.querySelectorAll('app-page-header nav a');
    expect([...above].map((a) => [words(a), a.getAttribute('href')])).toEqual([
      ['nav.home', '/home'],
    ]);
  });

  it('opens with the two numbers, and has a row for each student in its group, with the reason, since when, and one button', async () => {
    const page = await open();
    expect(words(page.el.querySelector('header'))).toContain('iep.overview.title Riyadh');
    expect(words(page.el.querySelector('h2'))).toBe(
      'iep.overview.numbers iep.overview.decisions.one iep.overview.looks.one',
    );
    expect([...page.el.querySelectorAll('h3')].map(words)).toEqual([
      'iep.overview.groups.decisions',
      'iep.overview.groups.looks',
    ]);
    expect(page.rows().map(words)).toEqual([
      'Reem RA-s1 iep.overview.reasons.RuleMet Looks up iep.overview.waiting.other iep.actions.confirm.open Reem',
      'Omar RA-s2 iep.overview.reasons.SessionLeftOpen iep.overview.sinceToday iep.overview.actions.SessionLeftOpen Omar',
    ]);
    for (const row of page.rows()) {
      expect(row.querySelectorAll('app-overview-reason :is(a, button)')).toHaveLength(1);
    }
    expect(page.el.textContent).not.toContain('%');
  });

  it('says so when nothing waits', async () => {
    const none = { waitingForDecision: 0, worthALook: 0, kinds: [], decisions: [], looks: [] };
    const page = await open(riyadh(none));
    expect(words(page.el.querySelector('h2'))).toBe('iep.overview.nothing');
    expect(page.rows()).toHaveLength(0);
  });

  it('narrows the rows by a kind on a tap, and shows all on the next one', async () => {
    const page = await open();
    const kinds = () => [...page.el.querySelectorAll('.kinds button')];
    expect(kinds().map(words)).toEqual([
      'iep.overview.kinds.Mastery 1',
      'iep.overview.kinds.Sessions 1',
    ]);

    await page.click(page.button('iep.overview.kinds.Sessions'));
    await page.answer(riyadh({ decisions: [] }), 'Sessions');
    expect(kinds().map((k) => k.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(page.rows()).toHaveLength(1);
    // The numbers stay those of all students.
    expect(words(page.el.querySelector('h2'))).toContain('iep.overview.decisions.one');

    await page.click(page.button('iep.overview.kinds.Sessions'));
    await page.answer(riyadh());
    expect(page.rows()).toHaveLength(2);
  });

  it('opens a row on its own request, with the other reasons and how the IEP goes', async () => {
    const page = await open();
    const opened = await openRow(page, 'Reem', ofReem());
    expect(page.button('Reem')!.getAttribute('aria-expanded')).toBe('true');
    // Not again the one that is on the row.
    const others = [...opened.querySelectorAll('app-overview-reason')];
    expect(others).toHaveLength(1);
    expect(others[0].querySelector('a')!.getAttribute('href')).toBe('/iep/reports/r1');
    expect([...opened.querySelectorAll('dd')].map(words)).toEqual([
      '62.5%',
      ...['iep.overview.facts.of 3 5', 'iep.overview.facts.of 12 40', '2'],
      'iep.overview.report.ToPublish',
    ]);
    expect(page.link('iep.overview.openIeps', opened)!.getAttribute('href')).toBe(
      '/iep/students/s1',
    );

    await page.click(page.button('Reem'));
    expect(page.el.querySelector('app-overview-student')).toBeNull();
  });

  it.each([
    ['Referral', '/diagnosis/referrals/x1'],
    ['GuardianUpload', '/diagnosis/students/s1'],
    ['DiagnosisToApprove', '/diagnosis/educational-diagnoses/x1/review'],
    ['DraftIep', '/iep/ieps/i1'],
    ['PendingObjective', '/iep/ieps/i1#objective-x1'],
    ['Suggestion', '/iep/ieps/i1'],
    ['ToReassign', '/iep/ieps/i1'],
    ['SessionChange', '/iep/sessions/x1'],
    ['NeedsRescheduling', '/iep/class-schedule?inBranch=b1&reschedule=x1'],
    ['ReportToPublish', '/iep/reports/x1'],
    ['OverdueConversation', '/conversations/x1'],
    ['NoImprovement', '/iep/ieps/i1#objective-x1'],
    ['NoSession', '/iep/ieps/i1#objective-x1'],
    ['CheckDue', '/iep/ieps/i1#objective-x1'],
    ['SessionLeftOpen', '/iep/sessions/x1'],
    ['IepEnding', '/iep/ieps/i1'],
    ['ReDiagnosisDue', '/diagnosis/students/s1'],
    ['ReviewDate', '/diagnosis/educational-diagnoses/x1'],
  ] as const)('leads from %s to where it is decided', async (kind, href) => {
    const page = await open(riyadh({ decisions: [{ student: reem, reason: reason(kind) }] }));
    expect(page.row('Reem').querySelector('app-overview-reason a')!.getAttribute('href')).toBe(
      href,
    );
  });

  describe('when a mastery is confirmed in place', () => {
    const IEP = `${API}/ieps/i1`;
    async function confirm(page: Opened) {
      await page.click(page.button('iep.actions.confirm.open'));
      page.http.expectOne(IEP).flush({ id: 'i1', version: 7 });
      await page.render();
      return page.http.expectOne(`${IEP}/objectives/o1/master`);
    }

    it('asks first, sends the version of the IEP, and moves the student to the list below', async () => {
      const page = await open();
      const sent = await confirm(page);
      expect(page.asked[0]).toMatchObject({ params: { name: 'Looks up' } });
      expect(sent.request.headers.get('If-Match')).toBe('"7"');
      expect(sent.request.body).toEqual({ reason: null });
      sent.flush({ id: 'i1', version: 8 });
      await page.render();
      // Not before the new numbers are there: a screen reader would read the old ones.
      expect(document.activeElement).not.toBe(page.el.querySelector('h2'));

      await page.answer(
        riyadh({
          ...{ waitingForDecision: 0, nothingWaits: 1, decisions: [] },
          kinds: [{ kind: 'Sessions', students: 1 }],
        }),
      );
      expect(document.activeElement).toBe(page.el.querySelector('h2'));
      page.http
        .expectOne((r) => r.url === NOTHING_WAITS)
        .flush({ items: [reem], page: 1, pageSize: 20, totalCount: 1 });
      await page.render();
      expect(words(page.el.querySelector('h2'))).toContain('iep.overview.decisions.other');
      expect(page.row('Reem').closest('app-overview-nothing-waits')).not.toBeNull();
    });

    it('keeps the page when it cannot be read again, says so, and goes on when it can', async () => {
      const page = await openIep('/iep/overview/b1');
      const reads = async (value: BranchOverview | null) => {
        page.http
          .expectOne(ofOverview(null))
          .flush(value, value ? {} : { status: 503, statusText: 'Unavailable' });
        await page.render();
      };
      const lists = async (items: object[] | null) => {
        page.http
          .expectOne((r) => r.url === NOTHING_WAITS)
          .flush(
            items && { items, page: 1, pageSize: 20, totalCount: items.length },
            items ? {} : { status: 503, statusText: 'Unavailable' },
          );
        await page.render();
      };
      await reads(riyadh({ nothingWaits: 1 }));
      await lists([huda]);
      await page.type('#overview-search', 'Hu');
      await page.click(page.button('iep.actions.confirm.open'));
      page.http.expectOne(IEP).flush({ id: 'i1', version: 7 });
      await page.render();
      page.http.expectOne(`${IEP}/objectives/o1/master`).flush({ id: 'i1', version: 8 });
      await page.render();
      await reads(null);
      await lists(null);

      for (const name of ['Reem', 'Omar', 'Huda']) expect(page.button(name)).toBeDefined();
      expect(page.el.querySelector<HTMLInputElement>('#overview-search')!.value).toBe('Hu');
      expect(page.el.querySelectorAll('app-load-failed')).toHaveLength(2);

      await page.click(
        page.button('common.retry', page.el.querySelector('app-overview-nothing-waits')!),
      );
      await lists([huda, reem]);
      await page.click(page.button('common.retry'));
      await reads(riyadh({ nothingWaits: 2, waitingForDecision: 0, decisions: [] }));
      expect(page.el.querySelector('app-load-failed')).toBeNull();
      expect(page.el.querySelectorAll('app-overview-row')).toHaveLength(3);
      expect(document.activeElement).toBe(page.el.querySelector('h2'));
    });

    it('sends nothing when the answer is no', async () => {
      const page = await open();
      page.confirms.answer = false;
      await page.click(page.button('iep.actions.confirm.open'));
      page.http.expectNone(IEP);
    });

    it.each([
      [CONFLICT[0].code, 'iep.overview.changedMeanwhile'],
      ['iep.objectives.mastery_reason_needed', 'iep.overview.ruleNotMet'],
    ])('says why it was refused, and reads itself again: %s', async (code, says) => {
      const page = await open();
      (await confirm(page)).flush({ code }, CONFLICT[1]);
      await page.render();
      expect(words(page.el.querySelector('.alert'))).toBe(says);
      await page.answer(riyadh());
    });
  });

  it('has no button for whoever only reads, on a row and in an opened one', async () => {
    const noIds = { subjectId: null, iepId: null };
    const report = reason('ReportToPublish', noIds);
    const page = await open(
      riyadh({
        ...{ canDecide: false, looks: [] },
        decisions: [{ student: reem, reason: { ...met, ...noIds } }],
      }),
    );
    expect(words(page.el.querySelector('h2'))).toContain('iep.overview.decisionsOfSupervisor.one');
    const opened = await openRow(
      page,
      'Reem',
      ofReem({ canDecide: false, decisions: [{ ...met, ...noIds }, report] }),
    );
    expect(words(opened)).toContain('iep.overview.reasons.ReportToPublish');
    expect(page.el.querySelectorAll('app-overview-reason :is(a, button)')).toHaveLength(0);
  });

  it('lists those for whom nothing waits, a page at a time, and opens them too', async () => {
    const page = await openIep('/iep/overview/b1');
    page.http.expectOne(ofOverview(null)).flush(riyadh({ nothingWaits: 2 }));
    await page.render();
    const answer = async (n: string, items: object[]) => {
      page.http
        .expectOne((r) => r.url === NOTHING_WAITS && r.params.get('page') === n)
        .flush({ items, page: Number(n), pageSize: 20, totalCount: 2 });
      await page.render();
    };
    await answer('1', [huda]);
    await page.click(page.button('iep.overview.showMore'));
    await answer('2', [student('s4', 'Sami')]);
    const nothing = page.el.querySelector('app-overview-nothing-waits')!;
    expect(words(nothing)).toBe('Huda RA-s3 Sami RA-s4');
    expect(page.button('iep.overview.showMore')).toBeUndefined();

    await page.click(page.button('Huda'));
    page.http
      .expectOne(`${OVERVIEW}/students/s3`)
      .flush({ ...ofReem(), student: huda, decisions: [], iep: null });
    await page.render();
    expect(words(nothing)).toContain('iep.overview.noIep');
    // It can be about an IEP that is not shown.
    expect([...nothing.querySelectorAll('dd')].map(words)).toEqual([
      'iep.overview.report.ToPublish',
    ]);
  });

  it('searches in all branches, names the other ones, and opens what it found', async () => {
    const page = await open();
    const send = async (text: string) => {
      await page.type('#overview-search', text);
      await page.click(page.button('common.search'));
      return page.http.expectOne(
        (r) => r.url === `${OVERVIEW}/search` && r.params.get('search') === text,
      );
    };
    const answer = (items: object[], hasMore = false) => ({ items, hasMore });
    const both = [
      { student: huda, branchId: 'b2', branchNameAr: 'جدة', branchNameEn: 'Jeddah' },
      {
        student: student('s5', 'Lulu'),
        branchId: 'b1',
        branchNameAr: 'الرياض',
        branchNameEn: 'Riyadh',
      },
    ];
    (await send('u')).flush(answer(both));
    await page.render();
    const found = page.el.querySelector('app-overview-search')!;
    expect(page.rows(found).map(words)).toEqual(['Huda RA-s3 · Jeddah', 'Lulu RA-s5']);
    const status = () => words(found.querySelector('[role=status]'));
    expect(status()).toBe('iep.overview.search.found.other 2');
    await openRow(page, 'Huda', ofReem({ student: huda, branchId: 'b2' }));

    // What was found stays when it cannot be looked for again.
    (await send('u')).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.rows(found)).toHaveLength(2);
    expect(found.querySelector('app-load-failed')).not.toBeNull();

    (await send('l')).flush(answer(both, true));
    await page.render();
    expect(status()).toBe('iep.overview.search.more.other 2');

    (await send('zz')).flush(answer([]));
    await page.render();
    expect(words(found)).toContain('iep.overview.search.none');
    await page.type('#overview-search', '');
    expect(words(found)).not.toContain('iep.overview.search.none');
  });

  it('leads to the week that is not approved, while there is one', async () => {
    const page = await open(riyadh({ weekToApprove: '2026-04-12' }));
    expect(page.link('iep.overview.weekToApprove')!.getAttribute('href')).toBe(
      '/iep/class-schedule?inBranch=b1&week=2026-04-12',
    );
  });

  it('says why it cannot be opened, without a way to try again', async () => {
    const page = await openIep('/iep/overview/b1');
    page.http
      .expectOne(ofOverview(null))
      .flush({ code: 'iep.overview.not_for_role' }, { status: 403, statusText: 'Forbidden' });
    await page.render();
    expect(words(page.el.querySelector('.alert'))).toBe('iep.errors.overview.not_for_role');
    expect(page.button('common.retry')).toBeUndefined();
  });

  it('can be tried again when it could not be read', async () => {
    const page = await openIep('/iep/overview/b1');
    page.http.expectOne(ofOverview(null)).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    page.http.expectOne(ofOverview(null)).flush(riyadh());
    await page.render();
    expect(page.el.querySelectorAll('app-overview-row')).toHaveLength(2);
  });
});
