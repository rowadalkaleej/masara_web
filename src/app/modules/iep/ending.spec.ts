import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogState } from '@angular/material/dialog';
import { objectiveFragment } from '@core';
import { ConfirmService } from '@shared';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { canBePressed, expectFocusWaitsOn, pressEscape, tryToClose } from '@shared/testing';
import { IepEnding } from './data-access/ending-models';
import { HistoryItem, Iep } from './data-access/models';
import {
  activated,
  addedSection,
  completed,
  draft,
  mona,
  noSections,
  objective,
  readOnly,
  sara,
  social,
  speech,
  speechForm,
  started,
  suggested,
  suggestedAccommodation,
  teamMeeting,
  timetable,
  written,
} from './testing/iep-data';
import { CONFLICT, HISTORY, IEP, SET_UP, openIep, openPlan } from './testing/open-iep';
import { Opened, dialog, dialogGone, typeIn } from './testing/page-actions';

type Page = Pick<Opened, 'el' | 'render' | 'click' | 'button' | 'http'>;

/** Without the marks that keep a value in its place in the sentence. */
const words = (el: Element | null | undefined) =>
  el?.textContent
    ?.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const valueOf = (root: ParentNode, label: string) =>
  words(
    [...root.querySelectorAll('dt')].find((dt) => words(dt) === label)?.nextElementSibling ?? null,
  );
const card = (p: Page) => p.el.querySelector<HTMLElement>('app-end-card')!;
const menuButton = (p: Page) =>
  p.el.querySelector<HTMLButtonElement>('app-page-header [aria-haspopup=menu]');
const menuItems = () => [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];

/** Two presses: the menu, and what is in it. */
async function choose(p: Page, item: 'extend' | 'complete' | 'cancel') {
  await p.click(menuButton(p));
  await p.click(menuItems().find((i) => words(i) === `iep.ending.${item}.open`));
}
const send = (p: Page, item: 'extend' | 'complete' | 'cancel') =>
  p.button(`iep.ending.${item}.send`, dialog()!)!;

const inNotice = (ending: Partial<IepEnding> = {}): Iep => ({
  ...activated,
  ending: {
    period: 'Notice',
    endsInDays: 3,
    completesOn: '2026-07-03',
    unfinished: [],
    ...ending,
  },
});
/** An Active IEP on which an objective, a support service and an accommodation wait for a Supervisor. */
const waiting: Iep = {
  ...activated,
  skillServices: [{ ...activated.skillServices[0], objectives: [written] }],
  services: { ...activated.services, suggestedSupportServices: [suggested] },
  accommodations: { ...activated.accommodations, suggested: [suggestedAccommodation] },
};
const cancelled: Iep = {
  ...completed,
  status: 'Cancelled',
  ended: { how: 'Cancelled', at: '2026-06-01T08:00:00Z', by: sara, reason: 'Made by mistake' },
};

/** Answers the history that is read again after a change. */
const history = (p: Page) =>
  p.http
    .match((r) => r.url === HISTORY)
    .forEach((r) => r.flush({ items: [], page: 1, pageSize: 10, totalCount: 0 }));

describe('where an Active IEP stands', () => {
  it('is not said before the notice period', async () => {
    const page = await openPlan(activated);
    expect(card(page).querySelector('section')).toBeNull();
  });

  it.each([
    [0, 'iep.ending.today'],
    [1, 'iep.ending.endsIn.one'],
    [2, 'iep.ending.endsIn.other'],
  ])('says to every reader how many days are left: %i', async (endsInDays, text) => {
    const page = await openPlan(readOnly(inNotice({ endsInDays })));
    expect(words(card(page).querySelector('h2'))).toBe(text);
    expect(words(card(page))).toContain('iep.ending.completesOn 03/07/2026');
    // Above everything else of the page.
    const first = page.el.querySelector('app-iep-plan section.card')!;
    expect(card(page).contains(first)).toBe(true);
  });

  it('says that the end date passed', async () => {
    const page = await openPlan(inNotice({ period: 'Grace', endsInDays: null }));
    expect(words(card(page).querySelector('h2'))).toBe('iep.ending.passed');
  });

  it('lists what is unfinished, what waits for a Supervisor first, and leads to each', async () => {
    const section = { ...addedSection, state: 'Required' as const };
    const page = await openPlan({
      ...waiting,
      sections: { ...noSections, consultation: { ...noSections.consultation, section } },
      ending: inNotice({
        unfinished: [
          {
            kind: 'ObjectiveWithoutResponsible',
            id: 'o1',
            name: objective.performance,
            section: null,
          },
          { kind: 'EmptySection', id: null, name: null, section: 'Consultation' },
          { kind: 'PendingObjective', id: 'o9', name: written.performance, section: null },
          {
            kind: 'SupportServiceSuggestion',
            id: 'z1',
            name: { ar: 'دعم نفسي', en: 'Psychological support' },
            section: null,
          },
          {
            kind: 'AccommodationSuggestion',
            id: 'z2',
            name: { ar: 'مقعد أمامي', en: 'Front seat' },
            section: null,
          },
        ],
      }).ending,
    });
    const leads = [...card(page).querySelectorAll<HTMLElement>('li button')];
    expect(leads.map(words)).toEqual([
      'iep.ending.unfinished.PendingObjective Reads the names of friends',
      'iep.ending.unfinished.SupportServiceSuggestion Psychological support',
      'iep.ending.unfinished.AccommodationSuggestion Front seat',
      'iep.ending.unfinished.ObjectiveWithoutResponsible Reads ten words',
      'iep.activation.missing.Consultation',
    ]);
    expect([...card(page).querySelectorAll('h3')].map(words)).toEqual([
      'iep.ending.waiting',
      'iep.ending.rest',
    ]);
    // A name is in a language of its own, so it is kept apart in the sentence.
    expect(leads[0].textContent).toContain('\u2068Reads the names of friends\u2069');
    const places = [];
    for (const lead of leads) {
      await page.click(lead);
      places.push(document.activeElement!.id);
    }
    expect(places).toEqual([
      objectiveFragment('o9'),
      'suggestion-z1',
      'suggestion-z2',
      objectiveFragment('o1'),
      'section-Consultation',
    ]);
  });
});

describe('the menu to end or extend an IEP', () => {
  it('has all three on an Active IEP, and says what a Draft can only do', async () => {
    const page = await openPlan(activated);
    expect(words(menuButton(page))).toContain('iep.ending.menu');
    await page.click(menuButton(page));
    expect(menuItems().map(words)).toEqual([
      'iep.ending.extend.open',
      'iep.ending.complete.open',
      'iep.ending.cancel.open',
    ]);
  });

  it('only cancels a Draft', async () => {
    const page = await openPlan(started);
    expect(words(menuButton(page))).toContain('iep.ending.menuOfDraft');
    await page.click(menuButton(page));
    expect(menuItems().map(words)).toEqual(['iep.ending.cancel.open']);
  });

  it('is not there for who only reads', async () => {
    const page = await openPlan(readOnly(activated));
    expect(menuButton(page)).toBeNull();
  });

  it('gets the focus back when a dialog changes nothing', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    await page.click(page.button('iep.ending.keep', dialog()!));
    await dialogGone(page);
    expect(document.activeElement).toBe(menuButton(page));
  });
});

describe('the title bar of an IEP on a phone', () => {
  /** What leads to a page has its address behind it. */
  const actionsOf = (elements: Iterable<HTMLElement>) =>
    [...elements].map((el) => [words(el), el.getAttribute('href')].filter(Boolean).join(' '));
  const inBar = (p: Page) =>
    actionsOf(p.el.querySelectorAll<HTMLElement>('app-page-header [actions] :is(a, button)'));

  async function openOnAPhone(iep: Iep) {
    const width = new BehaviorSubject({ matches: true });
    TestBed.overrideProvider(BreakpointObserver, {
      useValue: {
        observe: (query: string) => (query === '(max-width: 639.98px)' ? width : EMPTY),
      },
    });
    return { page: await openPlan(iep), width };
  }

  /** With the key Escape. */
  async function closeMenu(page: Page) {
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(escape, 'keyCode', { value: 27 });
    document.activeElement!.dispatchEvent(escape);
    await page.render();
  }

  it('has one button beside "More", which has the others first, and three on a desktop', async () => {
    const { page, width } = await openOnAPhone({
      ...{ ...activated, canEdit: true, canPrint: true, canPrepareNext: true },
    });
    expect(inBar(page)).toEqual(['iep.diagnosisPage /diagnosis/students/s1', 'common.more']);
    await page.click(menuButton(page));
    expect(actionsOf(menuItems())).toEqual([
      'iep.changeRange /iep/ieps/i1/set-up',
      'iep.print.print /iep/ieps/i1/print',
      'iep.next.prepare.open',
      'iep.ending.extend.open',
      'iep.ending.complete.open',
      'iep.ending.cancel.open',
    ]);

    await closeMenu(page);

    // The phone is turned.
    width.next({ matches: false });
    await page.render();
    expect(inBar(page)).toEqual([
      'iep.diagnosisPage /diagnosis/students/s1',
      'iep.changeRange /iep/ieps/i1/set-up',
      'iep.print.print /iep/ieps/i1/print',
      'common.more',
    ]);
    await page.click(menuButton(page));
    expect(actionsOf(menuItems())).toEqual([
      'iep.next.prepare.open',
      'iep.ending.extend.open',
      'iep.ending.complete.open',
      'iep.ending.cancel.open',
    ]);
  });

  it.each([true, false])(
    'keeps a dialog with its reason when it is turned: %s',
    async (isPhone) => {
      const { page, width } = await openOnAPhone(activated);
      width.next({ matches: isPhone });
      await page.render();
      await choose(page, 'cancel');
      await typeIn(page, 'cancel-reason', 'He moved to another school');
      width.next({ matches: !isPhone });
      await page.render();
      // One that closes is still there until its animation has ended.
      const { openDialogs } = TestBed.inject(MatDialog);
      expect(openDialogs.map((d) => d.getState())).toEqual([MatDialogState.OPEN]);
      expect(document.querySelector<HTMLTextAreaElement>('#cancel-reason')!.value).toBe(
        'He moved to another school',
      );
    },
  );

  it('asks for the next IEP from the button "More", which gets the focus back', async () => {
    const { page } = await openOnAPhone({ ...activated, canPrepareNext: true });
    let asksFrom: Element | null = null;
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockImplementation(() => {
      asksFrom = document.activeElement;
      return Promise.resolve(false);
    });
    await page.click(menuButton(page));
    await page.click(menuItems().find((i) => words(i) === 'iep.next.prepare.open'));
    expect(asksFrom).toBe(menuButton(page));
  });

  it('keeps its open menu when it is turned, and has the focus on its button after it', async () => {
    const { page, width } = await openOnAPhone({ ...activated, canEdit: true, canPrint: true });
    await page.click(menuButton(page));
    const before = menuItems().map(words);
    const print = menuItems().find((i) => words(i) === 'iep.print.print')!;
    print.focus();
    width.next({ matches: false });
    await page.render();
    expect(menuItems().map(words)).toEqual(before);
    expect(document.activeElement).toBe(print);

    await closeMenu(page);
    expect(words(menuButton(page))).toContain('iep.ending.menu');
    expect(document.activeElement).toBe(menuButton(page));
  });

  it('has the focus on "More" when it was turned while it asks for the next IEP', async () => {
    // The question itself, in place of its answer.
    TestBed.overrideProvider(ConfirmService, { useFactory: () => new ConfirmService() });
    const { page, width } = await openOnAPhone({
      ...activated,
      canPrint: false,
      canPrepareNext: true,
    });
    width.next({ matches: false });
    await page.render();
    const next = page.button('iep.next.prepare.open', page.el.querySelector('app-page-header')!)!;
    next.focus();
    await page.click(next);
    expect(dialog()).not.toBeNull();
    width.next({ matches: true });
    await page.render();
    await page.click(page.button('common.cancel', dialog()!));
    await dialogGone(page);
    expect(document.activeElement).toBe(menuButton(page));
  });

  it('asks for the next IEP from "More" on a desktop too when it has more than three, and gives the focus back', async () => {
    const page = await openPlan({
      ...{ ...activated, canEdit: true, canPrint: true, canPrepareNext: true },
    });
    let asksFrom: Element | null = null;
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockImplementation(() => {
      asksFrom = document.activeElement;
      return Promise.resolve(true);
    });
    await page.click(menuButton(page));
    await page.click(menuItems().find((i) => words(i) === 'iep.next.prepare.open'));
    expect(asksFrom).toBe(menuButton(page));
    page.http
      .expectOne(`${IEP}/next`)
      .flush({ code: 'iep.new_draft.draft_exists', draftIepId: 'i8' }, CONFLICT[1]);
    await page.render();
    // Without it there is room for all, and the menu has its own name again.
    page.http.expectOne(IEP).flush({ ...activated, canEdit: true, canPrint: true });
    await page.render();
    expect(words(menuButton(page))).toContain('iep.ending.menu');
    expect(document.activeElement).toBe(menuButton(page));
  });

  it('has the focus on the menu when the next IEP can no longer be prepared', async () => {
    const page = await openPlan({ ...activated, canPrint: false, canPrepareNext: true });
    const next = page.button('iep.next.prepare.open', page.el.querySelector('app-page-header')!)!;
    next.focus();
    await page.click(next);
    // A browser takes the focus from a button that is disabled.
    next.blur();
    page.http
      .expectOne(`${IEP}/next`)
      .flush({ code: 'iep.new_draft.draft_exists', draftIepId: 'i8' }, CONFLICT[1]);
    await page.render();
    page.http.expectOne(IEP).flush(activated);
    await page.render();
    expect(document.activeElement).toBe(menuButton(page));
  });
});

describe('changing the end date', () => {
  it('shows the one it has, says what goes along, and takes today or a later day', async () => {
    const page = await openPlan(activated);
    await choose(page, 'extend');
    expect(valueOf(dialog()!, 'iep.ending.extend.now')).toBe('25/06/2026');
    expect(dialog()!.textContent).toContain('iep.ending.extend.whatItDoes');
    await page.click(send(page, 'extend'));
    expect(dialog()!.textContent).toContain('validation.required');
    // One that is past.
    await typeIn(page, 'new-end-date', '2026-06-26');
    await page.click(send(page, 'extend'));
    expect(dialog()!.textContent).toContain('iep.errors.end_date.too_early');
    page.http.expectNone(`${IEP}/end-date`);

    await typeIn(page, 'new-end-date', '2999-01-31');
    await page.click(send(page, 'extend'));
    const put = page.http.expectOne(`${IEP}/end-date`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('If-Match')).toBe('"7"');
    expect(put.request.body).toEqual({ endDate: '2999-01-31' });
    put.flush({ ...activated, endDate: '2999-01-31', version: 8 });
    await page.render();
    await dialogGone(page);
    expect(valueOf(page.el.querySelector('.facts')!, 'iep.endDate')).toBe('31/01/2999');
    expect(document.activeElement!.id).toBe('about-title');
  });

  const later = { ...activated, endDate: '2999-06-30' };
  const movesEarlier = (count: number) =>
    [{ code: 'iep.end_date.moves_earlier', count }, CONFLICT[1]] as const;

  it('asks before it moves to an earlier day, with how many sessions lose their day', async () => {
    const page = await openPlan(later);
    await choose(page, 'extend');
    await typeIn(page, 'new-end-date', '2999-01-31');
    await page.click(send(page, 'extend'));
    const first = page.http.expectOne(`${IEP}/end-date`);
    expect(first.request.body).toEqual({ endDate: '2999-01-31' });
    first.flush(...movesEarlier(3));
    await page.render();
    expect(page.asked[0].messageKey).toBe('iep.ending.extend.earlier.message');
    expect(page.asked[0].params).toEqual({
      date: '\u206831/01/2999\u2069',
      sessions: 'iep.sessionCount.other',
    });
    // It is a question, and the page is not out of date.
    page.http.expectNone(IEP);
    const second = page.http.expectOne(`${IEP}/end-date`);
    expect(second.request.body).toEqual({ endDate: '2999-01-31', confirmedSessions: 3 });

    // Another session got a day meanwhile, so it asks again.
    second.flush(...movesEarlier(4));
    await page.render();
    expect(page.asked).toHaveLength(2);
    const third = page.http.expectOne(`${IEP}/end-date`);
    expect(third.request.body).toEqual({ endDate: '2999-01-31', confirmedSessions: 4 });
    third.flush({ ...later, endDate: '2999-01-31', version: 8 });
    await page.render();
    await dialogGone(page);
  });

  it('asks also when no session loses its day, and changes nothing after a no', async () => {
    const page = await openPlan(later);
    page.confirms.answer = false;
    await choose(page, 'extend');
    await typeIn(page, 'new-end-date', '2999-01-31');
    await page.click(send(page, 'extend'));
    page.http.expectOne(`${IEP}/end-date`).flush(...movesEarlier(0));
    await page.render();
    expect(page.asked[0].messageKey).toBe('iep.ending.extend.earlier.none');
    page.http.expectNone(`${IEP}/end-date`);
    expect(document.querySelector<HTMLInputElement>('#new-end-date')!.value).toBe('2999-01-31');
    expect(dialog()!.querySelector('[role=alert]')).toBeNull();
  });

  it('keeps what was typed after a conflict, and sends it with the newest version', async () => {
    const page = await openPlan(activated);
    await choose(page, 'extend');
    await typeIn(page, 'new-end-date', '2999-01-31');
    send(page, 'extend').focus();
    await page.click(send(page, 'extend'));
    expectFocusWaitsOn('iep.ending.extend.send');
    await page.click(page.button('common.cancel', dialog()!));
    expect(dialog()).not.toBeNull();
    page.http.expectOne(`${IEP}/end-date`).flush(...CONFLICT);
    await page.render();
    page.http.expectOne(IEP).flush({ ...activated, endDate: '2998-01-31', version: 9 });
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.errors.conflict');
    expect(document.activeElement).toBe(dialog()!.querySelector('[role=alert]'));
    expect(valueOf(dialog()!, 'iep.ending.extend.now')).toBe('31/01/2998');
    await page.click(send(page, 'extend'));
    const again = page.http.expectOne(`${IEP}/end-date`);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toEqual({ endDate: '2999-01-31' });
  });

  it('is left by its buttons only once something was typed, also after a refusal', async () => {
    const page = await openPlan(activated);
    await choose(page, 'extend');
    await typeIn(page, 'new-end-date', '2999-01-31');
    pressEscape();
    await page.render();
    expect(dialog()).not.toBeNull();
    await page.click(send(page, 'extend'));
    page.http.expectOne(`${IEP}/end-date`).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    pressEscape();
    await page.render();
    expect(dialog()).not.toBeNull();
    await page.click(page.button('common.cancel', dialog()!));
    await dialogGone(page);
  });

  it('asks before the page is left with a date typed in', async () => {
    const page = await openPlan(activated);
    await choose(page, 'extend');
    await typeIn(page, 'new-end-date', '2999-01-31');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
  });
});

describe('the notice period and the grace period of an Active IEP', () => {
  const settings = (p: Page) => p.el.querySelector<HTMLElement>('app-settings-card')!;

  it('stand in the settings under the end of the IEP, and a grace period that would be over is refused at its field', async () => {
    const page = await openPlan(activated);
    expect(words(settings(page))).toContain('iep.settingsCard.groups.end');
    await page.click(page.button('iep.edit', settings(page)));
    await typeIn(page, 'noticeDays', '30');
    await typeIn(page, 'graceDays', '0');
    await page.click(page.button('common.save', settings(page)));
    const put = page.http.expectOne(`${IEP}/settings`);
    expect(put.request.body.settings).toMatchObject({ noticeDays: 30, graceDays: 0 });
    put.flush({ code: 'iep.grace_period.over' }, { status: 400, statusText: 'Bad Request' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...activated });
    await page.render();
    const field = settings(page).querySelector('#graceDays')!;
    expect(words(field.closest('app-form-field')!.querySelector('[role=alert]'))).toBe(
      'iep.errors.grace_period.over',
    );
    expect(document.activeElement).toBe(field);
    // Nothing else says it a second time.
    expect(settings(page).querySelectorAll('[role=alert]')).toHaveLength(1);

    // It can be sent again as it is, because the end date can have moved since.
    await page.click(page.button('common.save', settings(page)));
    page.http.expectOne(`${IEP}/settings`).flush({ ...activated, version: 8 });
    await page.render();
    expect(settings(page).querySelector('form')).toBeNull();
  });
});

describe('completing an IEP by hand', () => {
  const COMPLETE = `${IEP}/complete`;

  it('is one request, and the page is read only after it', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    expect(dialog()!.textContent).toContain('iep.ending.complete.whatItDoes');
    expect(dialog()!.textContent).toContain('iep.ending.plannedNotHeld');
    await page.click(send(page, 'complete'));
    const post = page.http.expectOne(COMPLETE);
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    expect(post.request.body).toEqual({ endAnyway: false });
    post.flush({ iep: completed });
    await page.render();
    await dialogGone(page);
    await page.render();
    expect(words(card(page).querySelector('h2'))).toBe('iep.ended.title.Completed');
    expect(document.activeElement!.id).toBe('end-title');
    expect(menuButton(page)).toBeNull();
    // Nobody asks about a re-diagnosis that cannot start.
    expect(page.asked).toEqual([]);
  });

  it('keeps its dialog open while it is sent, and lets it go when that failed', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    await page.click(send(page, 'complete'));
    tryToClose();
    await page.render();
    expect(dialog()).not.toBeNull();
    page.http.expectOne(COMPLETE).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    pressEscape();
    await dialogGone(page);
  });

  it('is not possible while something waits: each is named and leads to its place, also before the notice period', async () => {
    const page = await openPlan(waiting);
    await choose(page, 'complete');
    expect([...dialog()!.querySelectorAll('li button')].map(words)).toEqual([
      'iep.ending.unfinished.PendingObjective Reads the names of friends',
      'iep.ending.unfinished.SupportServiceSuggestion Psychological support',
      'iep.ending.unfinished.AccommodationSuggestion Front seat',
    ]);
    const button = send(page, 'complete');
    expect(button.disabled).toBe(true);
    expect(words(document.getElementById(button.getAttribute('aria-describedby')!))).toBe(
      'iep.ending.complete.blocked',
    );
    page.http.expectNone(COMPLETE);
    await page.click(dialog()!.querySelectorAll<HTMLElement>('li button')[1]);
    await dialogGone(page);
    await page.render();
    expect(document.activeElement!.id).toBe('suggestion-z1');
  });

  it('shows what a refusal names, until the page has read the IEP again', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    await page.click(send(page, 'complete'));
    const name = { ar: null, en: 'Counts to ten' };
    page.http.expectOne(COMPLETE).flush(
      {
        code: 'iep.completion.waiting',
        waiting: [{ kind: 'PendingObjective', id: 'o5', name, section: null }],
      },
      { status: 409, statusText: 'Conflict' },
    );
    await page.render();
    expect(words(dialog()!.querySelector('[role=alert]'))).toBe('iep.errors.completion.waiting');
    expect(words(dialog()!.querySelector('li'))).toContain('Counts to ten');
    expect(send(page, 'complete').disabled).toBe(true);
    page.http.expectOne(IEP).flush({ ...waiting, version: 9 });
    await page.render();
    expect(dialog()!.querySelectorAll('li')).toHaveLength(3);
  });

  const ofSession = (
    kind: 'DraftSession' | 'IncompleteSession' | 'SessionChange' | 'SessionFileRemoval',
    n: number,
  ) => ({
    ...{ kind, id: `${kind}-${n}`, name: { ar: 'نطق', en: 'Speech therapy' } },
    ...{ section: null, sessionId: `x${n}`, sessionNumber: n },
  });
  const refuse = async (page: Page, body: object) => {
    page.http.expectOne(COMPLETE).flush(body, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush({ ...activated, version: 9 });
    await page.render();
  };

  it('names the sessions that are not finished, and ends all the same when the Supervisor says so', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    await page.click(send(page, 'complete'));
    await refuse(page, {
      code: 'iep.completion.unfinished_sessions',
      unfinished: [ofSession('DraftSession', 3), ofSession('IncompleteSession', 5)],
    });
    const links = [...dialog()!.querySelectorAll('li a')];
    expect(links.map(words)).toEqual([
      'iep.ending.unfinished.DraftSession Speech therapy 3',
      'iep.ending.unfinished.IncompleteSession Speech therapy 5',
    ]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/iep/sessions/x3',
      '/iep/sessions/x5',
    ]);
    expect(dialog()!.textContent).toContain('iep.ending.unfinishedStay');
    expect([...dialog()!.querySelectorAll('mat-dialog-actions button')].map(words)).toEqual([
      'iep.ending.complete.wait',
      'iep.ending.complete.endAnyway',
    ]);
    await page.click(page.button('iep.ending.complete.endAnyway', dialog()!));
    const again = page.http.expectOne(COMPLETE);
    expect(again.request.headers.get('If-Match')).toBe('"9"');
    expect(again.request.body).toEqual({ endAnyway: true });
    again.flush({ iep: completed });
    await page.render();
    await dialogGone(page);
    expect(words(card(page).querySelector('h2'))).toBe('iep.ended.title.Completed');
  });

  it.each(['SessionChange', 'SessionFileRemoval'] as const)(
    'leads to a %s that waits, and can be tried again once the IEP was read again',
    async (kind) => {
      const page = await openPlan(activated);
      await choose(page, 'complete');
      await page.click(send(page, 'complete'));
      await refuse(page, { code: 'iep.completion.waiting', waiting: [ofSession(kind, 4)] });
      const link = dialog()!.querySelector('li a')!;
      expect(words(link)).toBe(`iep.ending.unfinished.${kind} Speech therapy 4`);
      expect(link.getAttribute('href')).toBe('/iep/sessions/x4');
      // Somebody can have decided since, which the IEP does not say.
      expect(canBePressed(send(page, 'complete'))).toBe(true);
    },
  );

  it('gives way when somebody else ended the IEP first, and the page says so', async () => {
    const page = await openPlan(activated);
    await choose(page, 'complete');
    await page.click(send(page, 'complete'));
    page.http
      .expectOne(COMPLETE)
      .flush({ code: 'iep.ieps.not_open' }, { status: 409, statusText: 'Conflict' });
    await page.render();
    page.http.expectOne(IEP).flush(cancelled);
    await page.render();
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe('iep.errors.ieps.not_open');
    expect(words(card(page).querySelector('h2'))).toBe('iep.ended.title.Cancelled');
  });

  async function completeWithOffer(answer: boolean) {
    const page = await openPlan(activated);
    page.confirms.answer = answer;
    await choose(page, 'complete');
    await page.click(send(page, 'complete'));
    page.http.expectOne(COMPLETE).flush({ iep: { ...completed, canStartReDiagnosis: true } });
    await page.render();
    await dialogGone(page).catch(() => undefined);
    await page.render();
    return page;
  }
  const OPTIONS = '/api/v1/diagnosis/students/s1/re-diagnosis-options';

  it('offers a re-diagnosis afterwards, and "Not now" is the whole answer', async () => {
    const page = await completeWithOffer(false);
    expect(page.asked).toHaveLength(1);
    expect(page.asked[0]).toMatchObject({
      titleKey: 'iep.ending.reDiagnosis.title',
      cancelKey: 'iep.ending.reDiagnosis.notNow',
    });
    page.http.expectNone(OPTIONS);
    expect(dialog()).toBeNull();
  });

  it('opens the dialog of the diagnosis page for it, which starts it', async () => {
    const page = await completeWithOffer(true);
    // Its code loads first.
    const options = await vi.waitFor(() => page.http.expectOne(OPTIONS), { timeout: 5000 });
    options.flush({
      fromDiagnosisId: 'e1',
      approvedAt: '2026-03-10T08:00:00Z',
      checklists: [],
      openDiagnosisId: null,
      hasHiddenSections: false,
    });
    await page.render();
    expect(dialog()!.textContent).toContain('diagnosis.reDiagnosis.start.clearsAnyDate');
    page.http.expectNone('/api/v1/diagnosis/students/s1/re-diagnoses');
    await page.click(page.button('diagnosis.reDiagnosis.start.confirm', dialog()!));
    page.http
      .expectOne('/api/v1/diagnosis/students/s1/re-diagnoses')
      .flush(
        { code: 'diagnosis.educational_diagnoses.already_open' },
        { status: 409, statusText: 'Conflict' },
      );
    await page.render();
    await dialogGone(page);
    expect(words(page.el.querySelector('[role=alert]'))).toBe(
      'diagnosis.errors.educational_diagnoses.already_open',
    );
  });
});

describe('ending an IEP as cancelled', () => {
  const CANCEL = `${IEP}/cancel`;

  it('needs a reason, says what happens to what waits, and has no button that only says "Cancel"', async () => {
    const page = await openPlan(activated);
    await choose(page, 'cancel');
    expect(dialog()!.textContent).toContain('iep.ending.cancel.whatItDoes');
    expect(dialog()!.textContent).toContain('iep.ending.plannedNotHeld');
    expect(dialog()!.textContent).toContain('iep.ending.unfinishedStay');
    expect([...dialog()!.querySelectorAll('button')].map(words)).toEqual([
      'iep.ending.keep',
      'iep.ending.cancel.send',
    ]);
    await page.click(send(page, 'cancel'));
    expect(dialog()!.textContent).toContain('validation.required');
    await typeIn(page, 'cancel-reason', '   ');
    await page.click(send(page, 'cancel'));
    page.http.expectNone(CANCEL);
    await typeIn(page, 'cancel-reason', ' Made by mistake ');
    await page.click(send(page, 'cancel'));
    const post = page.http.expectOne(CANCEL);
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    expect(post.request.body).toEqual({ reason: 'Made by mistake' });
    post.flush(cancelled);
    await page.render();
    await dialogGone(page);
    await page.render();
    expect(document.activeElement!.id).toBe('end-title');
    expect(valueOf(card(page), 'iep.actions.reason')).toBe('Made by mistake');
    // No re-diagnosis is offered after a cancel.
    expect(page.asked).toEqual([]);
  });

  it('is there on the first screen of a Draft too, which is then the page of a cancelled one', async () => {
    const page = await openIep('/iep/ieps/i1');
    page.http.expectOne(IEP).flush(draft);
    await page.render();
    page.http.expectOne(SET_UP);
    await choose(page, 'cancel');
    await typeIn(page, 'cancel-reason', 'Made by mistake');
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/students/s1');
    expect(page.asked).toHaveLength(1);
    await page.click(send(page, 'cancel'));
    page.http.expectOne(CANCEL).flush({ ...cancelled, startDate: null, endDate: null });
    await page.render();
    history(page);
    await dialogGone(page);
    await page.render();
    expect(words(card(page).querySelector('h2'))).toBe('iep.ended.title.Cancelled');
    expect(document.activeElement!.id).toBe('end-title');
  });
});

describe('an IEP that ended', () => {
  it('says how, when, by whom and why, and links to the other IEPs', async () => {
    const page = await openPlan(cancelled);
    expect(words(card(page).querySelector('h2'))).toBe('iep.ended.title.Cancelled');
    expect(valueOf(card(page), 'iep.ended.at')).toBe('01/06/2026');
    expect(valueOf(card(page), 'iep.ended.by')).toBe('Sara');
    expect(page.link('iep.ended.toList', card(page))!.getAttribute('href')).toBe(
      '/iep/students/s1',
    );
  });

  it('says when it ended by itself', async () => {
    const page = await openPlan({
      ...completed,
      ended: { ...completed.ended!, how: 'ByItself', by: null },
    });
    expect(valueOf(card(page), 'iep.ended.by')).toBe('iep.ended.byItself');
  });

  it('says that the IEP ended where the system rejected something, with no name', async () => {
    const byTheEnd = {
      rejectCode: 'IepEnded' as const,
      decidedBy: null,
      decidedAt: '2026-06-01T08:00:00Z',
    };
    const page = await openPlan({
      ...cancelled,
      academicServices: [
        {
          ...completed.academicServices[0],
          objectives: [
            {
              ...readOnly(waiting).skillServices[0].objectives[0],
              ownText: { ...written.ownText!, state: 'Rejected', ...byTheEnd },
            },
          ],
        },
      ],
      services: {
        ...completed.services,
        suggestedSupportServices: [
          {
            ...suggested,
            suggestion: { ...suggested.suggestion!, status: 'Rejected', ...byTheEnd },
          },
        ],
      },
    });
    for (const part of ['app-objective-view', 'app-support-service-item']) {
      const at = page.el.querySelector(part)!;
      expect(valueOf(at, 'iep.ownText.rejectReason')).toBe('iep.rejectCodes.IepEnded · 01/06/2026');
      expect(words(at)).not.toContain('rejectedBy');
      expect(words(at)).not.toContain('—');
    }
    expect(page.el.textContent).toContain('iep.ended.suggestions');
    expect(page.el.textContent).not.toContain('iep.services.suggestions.hint');
  });

  /** One with something in every part, as the API gives it after the end. */
  const full: Iep = {
    ...completed,
    services: {
      ...completed.services,
      sessionServices: [{ ...speech, provider: sara }],
      supportServices: [social],
      responsibleWithoutService: [mona],
    },
    sessionForms: [speechForm],
    classTimetable: timetable,
    teamMeeting: { ...teamMeeting, signedCopy: null },
    sections: readOnly({
      ...activated,
      sections: {
        ...noSections,
        transitionPlan: {
          section: { ...addedSection, hasEntry: true },
          type: 'Work',
          expectedDate: '2026-05-01',
          actions: [
            {
              id: 'x1',
              description: 'Visit',
              responsible: sara,
              dueDate: '2026-04-01',
              isDone: false,
              doneAt: null,
              doneBy: null,
            },
          ],
        },
      },
    }).sections,
    // Those who worked on it have left.
    careTeam: [
      {
        ...activated.careTeam[0],
        user: { id: 'u8', fullName: 'هند', fullNameEn: 'Hind' },
        hasAccess: false,
      },
    ],
  };

  it('has nothing to change and nothing that asks for work', async () => {
    const page = await openPlan(full);
    const plan = page.el.querySelector<HTMLElement>('app-iep-page')!;
    // What is left opens a file, says who did or who printed it, makes a progress report, or changes what the guardian sees.
    const buttons = [...plan.querySelectorAll('button:not(nav button)')].map(words);
    const left = /class\.pdf|common\.files|print\.log|iep\.guardianView|^iep\.reports\.create$/;
    expect(buttons.filter((b) => !left.test(b!))).toEqual([]);
    expect(plan.querySelector('form, input, textarea, mat-select, mat-checkbox')).toBeNull();
    page.http.expectNone((r) => r.url.includes('/care-team'));
    for (const asks of [
      'iep.points.waitsFor',
      'iep.goals.withoutObjectiveHint',
      'iep.objectives.leftTeam',
      'iep.careTeam.noAccess',
      'iep.services.warning',
      'iep.services.addedByMistake',
      'iep.services.totalUnknown',
      'iep.sessionForms.hint',
      'iep.transition.overdue',
      'iep.templateStays',
      'iep.activateBy',
      'iep.teamMeeting.copy.none',
    ]) {
      expect(plan.textContent).not.toContain(asks);
    }
  });

  it('says of an empty part that nothing was recorded, and not that something is still to come', async () => {
    const shown = { ...addedSection, canRemove: false };
    const page = await openPlan({
      ...cancelled,
      familyPriorities: null,
      sections: {
        behaviourPlan: { ...noSections.behaviourPlan, section: shown },
        transitionPlan: { ...noSections.transitionPlan, section: shown },
        familyRole: { ...noSections.familyRole, section: shown },
        consultation: { ...noSections.consultation, section: shown },
      },
    });
    const plan = page.el.querySelector('app-iep-page')!;
    expect(plan.textContent).not.toMatch(/iep\.[\w.-]+\.(empty|none|fromActive)\b/);
    for (const part of [
      'app-services-part',
      'app-accommodations-part',
      'app-placement-card',
      'app-class-timetable-card',
      'app-behaviour-plan-card',
      'app-transition-plan-card',
      'app-family-role-card',
      'app-consultation-card',
      'app-note-card',
    ]) {
      expect(page.el.querySelector(part)!.textContent).toContain('iep.ended.nothing');
    }
  });
});

describe('the history of the end', () => {
  it('has the new date, how it ended, and what the system did by itself', async () => {
    const value = (text: string) => ({ value: text, ar: null, en: null });
    const line = (kind: HistoryItem['kind'], by: HistoryItem['by'], changes: object[]) =>
      ({ id: kind, kind, by, at: '2026-06-01T08:00:00Z', changes }) as HistoryItem;
    const change = (field: string, before: string | null, after: string) => ({
      field,
      before: before === null ? null : value(before),
      after: value(after),
      of: null,
    });
    const page = await openPlan(completed, [
      line('PendingObjectiveRejected', null, [
        { ...change('reasonCode', null, 'IepEnded'), of: { value: null, ar: 'يقرأ', en: 'Reads' } },
      ]),
      line('Completed', null, [
        change('status', 'Active', 'Completed'),
        change('how', null, 'ByItself'),
      ]),
      line('EndDateChanged', sara, [change('endDate', '2026-06-25', '2026-07-31')]),
    ]);
    const lines = [...page.el.querySelectorAll('app-history-card ol > li')].map(words);
    expect(lines[0]).toContain('iep.history.bySystem · 01/06/2026');
    expect(lines[0]).toContain('iep.history.fields.reasonCode · Reads: iep.rejectCodes.IepEnded');
    expect(lines[1]).toContain('iep.history.kinds.Completed iep.history.bySystem');
    expect(lines[1]).toContain('iep.history.fields.how: iep.ended.how.ByItself');
    expect(lines[2]).toContain('Sara');
    expect(lines[2]).toContain('iep.history.fields.endDate');
  });
});
