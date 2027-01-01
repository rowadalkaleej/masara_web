import { SP } from '../data-access/permissions';
import { BASE, ended, erased, openErasure, pageOf, preview, request } from './testing';
import { canBePressed } from '@shared/testing';

const REQUESTS = `${BASE}/erasure-requests`;
const REQUEST = `${REQUESTS}/r1`;
const NAMED = /Salem Khaled[^]*RA-1/;
const refused = (code: string) =>
  [
    { code, title: '' },
    { status: 409, statusText: '' },
  ] as const;

describe('requests for erasure', () => {
  it('are read, not decided, by who only records them', async () => {
    const { el, button } = await openErasure({ permissions: [SP.erasureRequest] });
    expect(el.textContent).toContain('Salem Khaled');
    expect(el.textContent).toContain('خالد محمد');
    expect(el.textContent).toContain('19/01/2027');
    expect(el.querySelector('[role=tab]')).toBeNull();
    expect(button('approve.action')).toBeUndefined();
  });

  it('say of somebody whom the reader may not know that the name is not available', async () => {
    const extension = {
      days: 5,
      reason: null,
      at: '',
      byName: null,
      byNameEn: null,
      telling: 'No' as const,
    };
    const decision = {
      ...({ decision: 'Refused', refusalReason: 'CourtCase', note: null, telling: 'No' } as const),
      ...{ at: '2026-12-22T08:00:00Z', byName: null, byNameEn: null },
    };
    const { el } = await openErasure({
      requests: [
        {
          ...{ ...request, recordedByName: null, recordedByNameEn: null, isRecordedByHidden: true },
          extension: { ...extension, isByHidden: true },
          decision: { ...decision, isByHidden: true },
        },
        { ...request, id: 'r2', recordedByName: null, recordedByNameEn: null, extension, decision },
        {
          ...{ ...request, id: 'r3' },
          extension: { ...extension, byName: 'Ahmed', byNameEn: null },
          decision: { ...decision, byName: 'Huda', byNameEn: null },
        },
      ],
    });
    const unavailable = (field: string) =>
      [...el.querySelectorAll(`td.mat-column-${field}`)].map((cell) =>
        cell.textContent!.includes('audit.nameUnavailable'),
      );
    expect(unavailable('recorded')).toEqual([true, false, false]);
    expect(unavailable('decision')).toEqual([true, false, false]);
    expect(el.textContent).toContain('Huda');
  });

  it('start with those that wait, and show those that were decided when asked', async () => {
    const { http, settle, tick } = await openErasure({ requests: [] });
    document.querySelector<HTMLElement>('#erasure-show')!.click();
    await settle();
    await tick('mat-option:nth-of-type(2)');
    const next = http.expectOne((r) => r.url === REQUESTS);
    expect(next.request.params.get('open')).toBe('false');
  });

  it('name the student in the buttons, for who does not see the row', async () => {
    const { el } = await openErasure();
    const names = [...el.querySelectorAll('td button')].map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([
      'students.erasure.approve.named',
      'students.erasure.refuse.named',
      'students.erasure.extend.named',
    ]);
  });

  it('are kept in the address: which are shown, and the page of the list', async () => {
    const page = await openErasure({ requests: [] });
    await page.go('/erasure?show=decided&page=3&pageSize=50');
    const { params } = (await page.sent(REQUESTS)).request;
    expect(['open', 'page', 'pageSize'].map((p) => params.get(p))).toEqual(['false', '3', '50']);

    document.querySelector<HTMLElement>('#erasure-show')!.click();
    await page.settle();
    await page.tick('mat-option:nth-of-type(3)');
    expect(page.url()).toBe('/erasure?show=all&pageSize=50');
    const all = await page.sent(REQUESTS);
    expect(all.request.params.has('open')).toBe(false);
    expect(all.request.params.get('page')).toBe('1');
  });

  it('can be extended once, and only before the last day', async () => {
    const extension = {
      days: 5,
      reason: null,
      at: '',
      byName: null,
      byNameEn: null,
      telling: 'No' as const,
    };
    const { el } = await openErasure({
      requests: [
        request,
        { ...request, id: 'r2', extension },
        { ...request, id: 'r3', daysLeft: 0 },
        { ...request, id: 'r4', daysLeft: -3 },
      ],
    });
    const offered = [...el.querySelectorAll('mat-row, tr.mat-mdc-row')].map((row) =>
      row.textContent!.includes('extend.action'),
    );
    expect(offered).toEqual([true, false, false, false]);
  });

  describe('an approval', () => {
    async function openApproval(own: Partial<typeof preview> = {}) {
      const page = await openErasure();
      await page.press('approve.action');
      await page.answer(`${REQUEST}/preview`, { ...preview, ...own });
      return page;
    }

    it('first says what goes, what stays, until which day and why', async () => {
      const { dialog } = await openApproval();
      expect(dialog().querySelector('.goes')!.textContent).toContain('partTexts.Rest');
      const stays = dialog().querySelector('.stays')!.textContent;
      expect(stays).toContain('partTexts.Medical');
      expect(stays).toContain('approve.until');
      expect(dialog().textContent).toContain('erasure.backups');
    });

    it('names the student and their number, whatever is typed below', async () => {
      const { dialog, submit, type } = await openApproval();
      expect(dialog().getAttribute('aria-describedby')).toContain('erasure-student');
      await type('#approve-name', 'Somebody else');
      await submit();
      expect(dialog().querySelector('#erasure-student')!.textContent).toMatch(NAMED);
    });

    it.each([{ isActive: true }, { isOnHold: true }])('is not offered with %o', async (state) => {
      const { dialog, button } = await openApproval(state);
      expect(dialog().textContent).toContain(state.isActive ? 'approve.active' : 'approve.onHold');
      expect(button('approve.submit', dialog())).toBeUndefined();
    });

    it('asks each time whether the person is told, and for the name of the student', async () => {
      const { dialog, http, submit, tick, type } = await openApproval();
      expect(dialog().querySelector('app-tell-choice input:checked')).toBeNull();
      await submit();
      http.expectNone(`${REQUEST}/approve`);

      await tick('app-tell-choice input[value=true]');
      expect(dialog().textContent).not.toContain('tell.ruleDecision');
      await tick('app-tell-choice input[value=false]');
      expect(dialog().textContent).toContain('tell.ruleDecision');

      await type('#approve-name', 'Somebody else');
      await submit();
      http.expectNone(`${REQUEST}/approve`);

      await type('#approve-name', ' salem  khaled ');
      await submit();
      const sent = http.expectOne(`${REQUEST}/approve`);
      expect(sent.request.body).toEqual({ parts: ['Rest'], tell: false, note: null });
    });

    it('is confirmed again when something else goes than was shown', async () => {
      const page = await openApproval();
      await page.tick('app-tell-choice input[value=true]');
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
      (await page.sent(`${REQUEST}/approve`)).flush(...refused('students.erasure.parts_changed'));
      await page.answer(`${REQUEST}/preview`, {
        ...preview,
        goes: ['Rest', 'Medical'],
        stays: [],
        medicalKeptUntil: null,
      });
      expect(page.dialog().textContent).toContain('students.errors.erasure.parts_changed');
      expect(page.dialog().querySelector('.stays')).toBeNull();
      await page.submit();
      page.http.expectNone(`${REQUEST}/approve`);
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
      const sent = page.http.expectOne(`${REQUEST}/approve`);
      expect(sent.request.body.parts).toEqual(['Rest', 'Medical']);
    });

    it('cannot have the system tell a person without a contact', async () => {
      const page = await openErasure({ requests: [{ ...request, contact: null }] });
      await page.press('approve.action');
      await page.answer(`${REQUEST}/preview`, preview);
      const [yes, no] = page.dialog().querySelectorAll('app-tell-choice input');
      expect((yes as HTMLInputElement).disabled).toBe(true);
      expect((no as HTMLInputElement).disabled).toBe(false);
    });

    /** An approval that was sent and has no answer yet. */
    async function sendApproval(page: Awaited<ReturnType<typeof openErasure>>) {
      await page.press('approve.action');
      await page.answer(`${REQUEST}/preview`, preview);
      await page.tick('app-tell-choice input[value=true]');
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
    }

    it.each([
      { what: 'refused', said: 'students.errors.erasure.on_hold', close: 'common.cancel' },
      { what: 'lost', said: 'approve.noAnswer', close: 'common.close' },
    ])('says that it was $what also after Back, and reads the list then', async (its) => {
      const page = await openErasure();
      await sendApproval(page);
      page.confirms.answer = false;
      await page.back();
      expect(page.asked.map((a) => a.messageKey)).toEqual(['students.erasure.leave.running']);

      const sent = await page.sent(`${REQUEST}/approve`);
      if (its.what === 'lost') sent.error(new ProgressEvent('error'));
      else sent.flush(...refused('students.erasure.on_hold'));
      await page.settle();
      expect(page.dialog().textContent).toContain(its.said);
      page.http.expectNone((r) => r.url === REQUESTS);
      await page.press(its.close, page.dialog());
      await page.answer(REQUESTS, pageOf());
    });

    it('says it, and the list is read, also when Back opened another tab meanwhile', async () => {
      const ENDED = `${BASE}/ended-periods`;
      const nobody = { ended: [], onHold: [], withoutDay: [] };
      const page = await openErasure({ tab: 'ended' });
      await page.answer(ENDED, nobody);
      await page.go('/erasure');
      await page.answer(REQUESTS, pageOf(request));
      await sendApproval(page);
      await page.back();
      await page.answer(ENDED, nobody);
      (await page.sent(`${REQUEST}/approve`)).flush(...refused('students.erasure.on_hold'));
      await page.settle();
      expect(page.dialog().textContent).toContain('students.errors.erasure.on_hold');
      await page.press('common.cancel', page.dialog());
      await page.answer(ENDED, nobody);
    });

    it('closes with the page', async () => {
      const page = await openApproval();
      expect(await page.leave()).toBe(true);
      expect(page.dialog()).toBeNull();
    });

    it('shows who received the data until the administrator is done, and asks before leaving', async () => {
      const page = await openApproval();
      const { el, asked, confirms } = page;
      await page.tick('app-tell-choice input[value=true]');
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
      await page.answer(`${REQUEST}/approve`, { request, erased: erased('s1', 'Hope Centre') });
      await page.answer(REQUESTS, pageOf());
      expect(el.querySelector('app-recipients-card')!.textContent).toContain('Hope Centre');

      const closing = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(closing);
      expect(closing.defaultPrevented).toBe(true);
      confirms.answer = false;
      expect(await page.leave()).toBe(false);
      expect(asked.map((a) => a.messageKey)).toEqual(['students.erasure.leave.recipients']);

      await page.press('recipients.done');
      expect(el.querySelector('app-recipients-card')).toBeNull();
      expect(await page.leave()).toBe(true);
      expect(asked).toHaveLength(1);
    });

    it('prints and copies who received the data', async () => {
      const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      try {
        const page = await openApproval();
        await page.tick('app-tell-choice input[value=true]');
        await page.type('#approve-name', 'سالم خالد');
        await page.submit();
        const recipients = [
          { kind: 'OutsideCentre', name: 'Hope Centre', nameEn: null },
          { kind: 'Guardian', name: 'خالد محمد', nameEn: 'Khaled Mohammed' },
        ];
        await page.answer(`${REQUEST}/approve`, {
          request,
          erased: { ...erased('s1'), recipients },
        });
        expect(page.el.querySelector('app-recipients-card')!.textContent).toContain('Khaled Moh');
        await page.press('recipients.print');
        expect(print).toHaveBeenCalledOnce();
        await page.press('recipients.copy');
        expect(writeText).toHaveBeenCalledWith(
          expect.stringMatching(/Salem Khaled[^]*Hope Centre[^]*Khaled Mohammed/),
        );
        expect(page.el.textContent).toContain('recipients.copied');
        // The backups are for the administrator only.
        expect(JSON.stringify(writeText.mock.calls)).not.toContain('backups');
        const card = page.el.querySelector('app-recipients-card')!;
        expect(card.querySelector('.no-print.backups')!.textContent).toContain('erasure.backups');
      } finally {
        Reflect.deleteProperty(navigator, 'clipboard');
        print.mockRestore();
      }
    });

    it('says why it was refused, and asks again', async () => {
      const page = await openApproval();
      await page.tick('app-tell-choice input[value=true]');
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
      (await page.sent(`${REQUEST}/approve`)).flush(...refused('students.erasure.on_hold'));
      await page.settle();
      expect(page.dialog().textContent).toContain('students.errors.erasure.on_hold');
      expect(canBePressed(page.button('approve.submit', page.dialog())!)).toBe(true);
    });

    it('does not offer to try again when no answer came, because the data can be gone', async () => {
      const page = await openApproval();
      await page.tick('app-tell-choice input[value=true]');
      await page.type('#approve-name', 'سالم خالد');
      await page.submit();
      (await page.sent(`${REQUEST}/approve`)).error(new ProgressEvent('error'));
      await page.settle();
      expect(page.dialog().textContent).toContain('approve.noAnswer');
      expect(page.button('approve.submit', page.dialog())).toBeUndefined();
    });
  });

  it('are refused with a reason of the list', async () => {
    const page = await openErasure();
    await page.press('refuse.action');
    expect(page.dialog().querySelector('#erasure-student')!.textContent).toMatch(NAMED);
    await page.tick('app-tell-choice input[value=true]');
    await page.submit();
    page.http.expectNone(`${REQUEST}/refuse`);
    await page.tick('input[value=UnusualEffort]');
    await page.type('#refuse-note', ' for us ');
    await page.submit();
    expect((await page.sent(`${REQUEST}/refuse`)).request.body).toEqual({
      reason: 'UnusualEffort',
      tell: true,
      note: 'for us',
    });
  });

  it('are extended with days, a reason and the choice of telling', async () => {
    const page = await openErasure();
    await page.press('extend.action');
    expect(page.dialog().querySelector('#erasure-student')!.textContent).toMatch(NAMED);
    await page.type('#extend-days', '31');
    await page.type('#extend-reason', 'More files');
    await page.tick('app-tell-choice input[value=false]');
    expect(page.dialog().textContent).toContain('tell.ruleExtension');
    await page.submit();
    page.http.expectNone(`${REQUEST}/extend`);
    await page.type('#extend-days', '٣٠');
    await page.submit();
    expect((await page.sent(`${REQUEST}/extend`)).request.body).toEqual({
      days: 30,
      reason: 'More files',
      tell: false,
    });
  });
});

describe('students whose period has ended', () => {
  const LIST = `${BASE}/ended-periods`;
  const erase = (n: number) => `${BASE}/s${n}/erase`;

  async function openEnded(...items: ReturnType<typeof ended>[]) {
    const page = await openErasure({ tab: 'ended' });
    const withoutDay = [{ ...ended(9), lastLeftOn: '2024-06-30' }];
    await page.answer(LIST, { ended: items, onHold: [ended(8)], withoutDay });
    return page;
  }

  /** Chooses all and confirms. */
  async function start(...items: ReturnType<typeof ended>[]) {
    const page = await openEnded(...items);
    await page.tick('.toolbar input[type=checkbox]');
    await page.press('ended.erase');
    await page.type('#erase-confirm', items.length === 1 ? items[0].nameEn! : `${items.length}`);
    await page.submit();
    return page;
  }

  it('stand apart from those on hold and those without a day', async () => {
    const { el } = await openEnded(ended(1));
    expect(el.querySelector('app-data-table')!.textContent).toContain('Student 1');
    expect(el.querySelector('app-data-table')!.textContent).toContain('30/06/2026');
    expect(el.querySelector('app-data-table')!.textContent).not.toMatch(/Student [89]/);
    expect(el.querySelector('.on-hold')!.textContent).toContain('Student 8');
    expect(el.querySelector('.without-day')!.textContent).toMatch(/Student 9[^]*30\/06\/2024/);
  });

  it('are not erased before somebody is chosen, and the button says so', async () => {
    const { button, dialog, tick } = await openEnded(ended(1));
    const erase = button('ended.erase')!;
    const reason = () =>
      document.getElementById(erase.getAttribute('aria-describedby') ?? '')?.textContent;
    // It can be reached, so that its reason can be read.
    expect(erase.disabled).toBe(false);
    expect(erase.getAttribute('aria-disabled')).toBe('true');
    expect(reason()).toContain('ended.chooseFirst');
    erase.click();
    expect(dialog()).toBeNull();
    await tick('.toolbar input[type=checkbox]');
    expect(erase.getAttribute('aria-disabled')).not.toBe('true');
    expect(reason()).toBeUndefined();
  });

  it('open by their address also from another tab of the page, and Back returns to them', async () => {
    const nobody = { ended: [], onHold: [], withoutDay: [] };
    const page = await openErasure();
    await page.go('/erasure?tab=ended');
    await page.answer(LIST, nobody);
    page.el.querySelectorAll<HTMLElement>('[role=tab]')[2].click();
    await page.answer(`${BASE}/erasure-holds`, []);
    expect(page.url()).toBe('/erasure?tab=holds');
    await page.back();
    await page.answer(LIST, nobody);
    expect(page.url()).toBe('/erasure?tab=ended');
  });

  it('cannot be chosen while a request is open', async () => {
    const { el, tick, press, dialog } = await openEnded(
      ended(1),
      ended(2, { hasOpenRequest: true }),
    );
    await tick('.toolbar input[type=checkbox]');
    expect(el.textContent).toContain('ended.openRequest');
    await press('ended.erase');
    expect(dialog().textContent).toContain('Student 1');
    expect(dialog().textContent).not.toContain('Student 2');
  });

  it('are all named, and erased only when how many they are is typed in', async () => {
    const { tick, press, type, submit, dialog, http } = await openEnded(ended(1), ended(2));
    await tick('.toolbar input[type=checkbox]');
    await press('ended.erase');
    expect(dialog().textContent).toMatch(/Student 1[^]*Student 2/);
    await type('#erase-confirm', '3');
    await submit();
    http.expectNone(erase(1));
    await type('#erase-confirm', '٢');
    await submit();
    http.expectOne(erase(1));
  });

  it('are erased one after the other, and in the end it says who was not and why', async () => {
    const page = await start(ended(1), ended(2, { parts: ['Rest', 'Medical'] }), ended(3));
    const { el, http } = page;
    const first = http.expectOne(erase(1));
    expect(first.request.body).toEqual({ parts: ['Rest'] });
    http.expectNone(erase(2));
    expect(el.querySelector('.run mat-progress-bar')).not.toBeNull();
    first.flush(erased('s1', 'Hope Centre'));

    const second = await page.sent(erase(2));
    expect(second.request.body).toEqual({ parts: ['Rest', 'Medical'] });
    second.flush(...refused('students.erasure.parts_changed'));
    await page.answer(erase(3), erased('s3', 'Light Centre'));

    expect(el.querySelector('.run mat-progress-bar')).toBeNull();
    const why = el.querySelector('.run .refused')!.textContent;
    expect(why).toContain('Student 2');
    expect(why).toContain('students.errors.erasure.parts_changed');
    expect(el.querySelector('app-recipients-card')!.textContent).toMatch(
      /Hope Centre[^]*Light Centre/,
    );
    // What was not erased is on the list again.
    await page.answer(LIST, { ended: [ended(2)], onHold: [], withoutDay: [] });
    expect(el.querySelector('app-data-table')!.textContent).toContain('Student 2');
  });

  it('are not tried any more once the connection is gone', async () => {
    const page = await start(ended(1), ended(2), ended(3));
    page.http.expectOne(erase(1)).error(new ProgressEvent('error'));
    await page.settle();
    page.http.expectNone(erase(2));
    // Nobody knows whether this one was erased, so it is not among those who were not.
    expect(page.el.querySelector('.run .unknown')!.textContent).toMatch(
      /run\.unknown[^]*run\.noAnswer[^]*Student 1/,
    );
    expect(page.el.querySelector('.run .refused')).toBeNull();
    expect(page.el.querySelector('.run')!.textContent).toContain('run.notReached');
  });

  it('go on being erased when the tab is left', async () => {
    const page = await start(ended(1), ended(2));
    page.el.querySelectorAll<HTMLElement>('[role=tab]')[2].click();
    await page.answer(erase(1), erased('s1'));
    await page.answer(erase(2), erased('s2'));
    expect(page.el.querySelectorAll('app-recipients-card article')).toHaveLength(2);
  });

  it('ask before the page is left in the middle, and the others are then not erased', async () => {
    const page = await start(ended(1), ended(2));
    const first = page.http.expectOne(erase(1));
    page.confirms.answer = false;
    expect(await page.leave()).toBe(false);
    expect(page.asked.at(-1)!.messageKey).toBe('students.erasure.leave.running');
    page.confirms.answer = true;
    expect(await page.leave()).toBe(true);
    first.flush(erased('s1'));
    await page.settle();
    page.http.expectNone(erase(2));
  });

  it('are taken off the list by a hold', async () => {
    const page = await openEnded(ended(1));
    await page.press('hold.action');
    await page.tick('input[value=Complaint]');
    await page.submit();
    const sent = await page.sent(`${BASE}/s1/erasure-hold`);
    expect(sent.request.body).toEqual({ reason: 'Complaint', note: null });
    sent.flush({});
    await page.answer(LIST, { ended: [], onHold: [ended(1)], withoutDay: [] });
    expect(page.el.querySelector('.on-hold')!.textContent).toContain('Student 1');
  });
});

it('a hold is lifted after asking', async () => {
  const page = await openErasure({ tab: 'holds' });
  const hold = {
    id: 'h1',
    studentId: 's1',
    studentNameAr: 'سالم',
    studentNameEn: null,
    studentNumber: 'RA-1',
    branchId: 'ruh',
    studentStatus: 'Active',
    reason: 'CourtCase',
    note: null,
    placedAt: '2026-12-20T08:00:00Z',
    placedByName: null,
    placedByNameEn: null,
  };
  await page.answer(`${BASE}/erasure-holds`, [hold]);
  expect(page.button('hold.lift')!.getAttribute('aria-label')).toBe(
    'students.erasure.hold.liftNamed',
  );
  await page.press('hold.lift');
  expect(page.asked[0].messageKey).toBe('students.erasure.hold.liftMessage');
  (await page.sent(`${BASE}/s1/erasure-hold/lift`)).flush(null);
  await page.answer(`${BASE}/erasure-holds`, []);
  expect(page.el.textContent).toContain('hold.empty');
});
