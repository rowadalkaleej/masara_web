import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { Iep } from './data-access/models';
import { IepSessionService } from './data-access/service-models';
import { completed, mona, readOnly, sara, speech, started } from './testing/iep-data';
import { IEP, openPlan } from './testing/open-iep';
import { Opened, choose, dialog, typeIn } from './testing/page-actions';
import { withSessions } from './testing/session-data';

const SERVICE = `${IEP}/session-services/v1`;
const ADD = 'iep.sessions.add';
const conflict = { status: 409, statusText: 'Conflict' };
const removesDays = (...days: string[]) =>
  [{ code: 'iep.sessions.removes_days', days, count: days.length }, conflict] as const;

const withService = (extra: Partial<IepSessionService>, version = 7): Iep => ({
  ...withSessions,
  version,
  services: {
    ...withSessions.services,
    sessionServices: [{ ...speech, totalSessions: 24, ...extra }],
  },
});
/** Sara is on the care team too, and can give the service. */
const withSara: Iep = {
  ...withService({}),
  careTeam: [mona, sara].map((user) => ({
    ...withSessions.careTeam[0],
    user,
  })),
};
const item = (p: Opened) => p.el.querySelector<HTMLElement>('app-session-service-item')!;
const total = (p: Opened) =>
  [...item(p).querySelectorAll('dt')]
    .find((dt) => dt.textContent!.trim() === 'iep.services.total')!
    .nextElementSibling!.textContent!.replace(/\s+/g, ' ')
    .trim();

afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

describe('an extra session', () => {
  it('is added with one press, says so, and is counted in the total', async () => {
    const page = await openPlan(withService({}));
    expect(total(page)).toBe('24 · iep.services.calculated');
    await page.click(page.button(ADD, item(page)));
    const post = page.http.expectOne(`${SERVICE}/sessions`);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('If-Match')).toBe('"7"');
    expect(post.request.body).toBeNull();
    post.flush(withService({ totalSessions: 25, extraSessions: 1 }, 8));
    await page.render();
    expect(total(page)).toBe('25 · iep.services.withExtra.one');
    expect(TestBed.inject(NotificationService).notifications().at(-1)!.messageKey).toBe(
      'iep.sessions.added',
    );
    // For the next one.
    expect(document.activeElement).toBe(page.button(ADD, item(page)));
  });

  it('is not offered on a Draft, on a service or an IEP that ended, nor to who only reads', async () => {
    for (const iep of [
      { ...started, services: withService({}).services },
      withService({ hasEnded: true }),
      { ...completed, services: withService({}).services },
      readOnly(withService({})),
    ]) {
      const page = await openPlan(iep);
      expect(page.button(ADD, item(page))).toBeUndefined();
      TestBed.resetTestingModule();
    }
  });

  it('says at the service why it was refused', async () => {
    const page = await openPlan(withService({}));
    await page.click(page.button(ADD, item(page)));
    page.http.expectOne(`${SERVICE}/sessions`).flush({ code: 'iep.sessions.at_limit' }, conflict);
    await page.render();
    page.http.expectOne(IEP).flush(withService({}, 9));
    await page.render();
    expect(item(page).querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.sessions.at_limit',
    );
  });

  it('can be taken off again by the way back to the calculated total', async () => {
    const page = await openPlan(withService({ totalSessions: 25, extraSessions: 1 }));
    await page.click(page.button('iep.services.actions.total.open'));
    await page.click(page.button('iep.services.actions.total.calculate'));
    expect(page.http.expectOne(`${SERVICE}/total`).request.body).toEqual({ totalSessions: null });
  });
});

describe('a change that removes sessions with a day', () => {
  /** Opens each form, fills it in and presses its button. `rest` is what it sends beside the confirmation. */
  const places: {
    name: string;
    iep: Iep;
    url: string;
    rest: object;
    fill: (p: Opened) => Promise<void>;
    send: (p: Opened) => Promise<void>;
    /** What was typed. A choice from a list is not. */
    field?: [id: string, value: string];
  }[] = [
    {
      name: 'the total',
      iep: withService({}),
      url: `${SERVICE}/total`,
      rest: { totalSessions: 5 },
      fill: async (p) => {
        await p.click(p.button('iep.services.actions.total.open'));
        await typeIn(p, 'total-v1', '5');
      },
      send: (p) => p.click(p.button('iep.services.actions.total.send')),
      field: ['total-v1', '5'],
    },
    {
      name: 'the end of the service',
      iep: withService({}),
      url: `${SERVICE}/end`,
      rest: { endDate: '2026-04-30' },
      fill: async (p) => {
        await p.click(p.button('iep.services.actions.end.open', item(p)));
        await typeIn(p, 'last-day-v1', '2026-04-30');
      },
      send: (p) => p.click(p.button('iep.services.actions.end.send')),
      field: ['last-day-v1', '2026-04-30'],
    },
    {
      name: 'the change of the service',
      iep: withService({}),
      url: SERVICE,
      rest: { sessionsPerWeek: 1 },
      fill: async (p) => {
        await p.click(p.button('iep.edit', item(p)));
        await typeIn(p, 'per-week-v1', '1');
      },
      send: (p) => p.click(p.button('common.save', item(p))),
      field: ['per-week-v1', '1'],
    },
    {
      name: 'another provider',
      iep: withSara,
      url: `${SERVICE}/provider`,
      rest: { providerId: 'u1' },
      fill: async (p) => {
        await p.click(p.button('iep.services.actions.provider.open'));
        await choose(p, 'provider-v1', 'Sara');
      },
      send: (p) => p.click(p.button('iep.services.actions.provider.send')),
    },
    {
      name: 'a later end date',
      iep: withService({}),
      url: `${IEP}/end-date`,
      rest: { endDate: '2999-01-31' },
      fill: async (p) => {
        await p.click(p.el.querySelector<HTMLElement>('app-end-menu button'));
        await p.click(
          [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find((m) =>
            m.textContent!.includes('iep.ending.extend.open'),
          ),
        );
        await typeIn(p, 'new-end-date', '2999-01-31');
      },
      send: (p) => p.click(p.button('iep.ending.extend.send', dialog()!)),
      field: ['new-end-date', '2999-01-31'],
    },
    {
      name: 'the reopening',
      iep: { ...completed, canReopen: true },
      url: `${IEP}/reopen`,
      rest: { reason: 'Too early', endDate: '2999-01-31' },
      fill: async (p) => {
        await p.click(p.button('iep.reopen.open'));
        await typeIn(p, 'reopen-reason', 'Too early');
        await typeIn(p, 'reopen-end-date', '2999-01-31');
      },
      send: (p) => p.click(p.button('iep.reopen.send', dialog()!)),
      field: ['reopen-reason', 'Too early'],
    },
  ];

  it.each(places)('is confirmed with the days that were shown: $name', async (place) => {
    const page = await openPlan(place.iep);
    await place.fill(page);
    await place.send(page);
    const first = page.http.expectOne(place.url);
    expect(first.request.body).toMatchObject(place.rest);
    expect(first.request.body).not.toHaveProperty('confirmedDays');
    const days = ['2026-04-06', '2026-04-08', '2026-04-08'];
    first.flush(...removesDays(...days));
    await page.render();
    const [asked] = page.asked;
    expect(asked.messageKey).toBe('iep.sessions.removal.message');
    expect(asked.params!['days']).toBe(
      '\u206806/04/2026\u2069 and \u206808/04/2026\u2069 (iep.sessionCount.other)',
    );
    // It is a question, and the page is not out of date.
    page.http.expectNone(IEP);
    const second = page.http.expectOne(place.url);
    expect(second.request.body).toEqual({ ...first.request.body, confirmedDays: days });
    expect(second.request.headers.get('If-Match')).toBe(first.request.headers.get('If-Match'));

    // Somebody set another day meanwhile, so the answer has other days.
    const newer = ['2026-04-06', '2026-04-09'];
    second.flush(...removesDays(...newer));
    await page.render();
    expect(page.asked).toHaveLength(2);
    expect(page.asked[1].messageKey).toBe('iep.sessions.removal.again');
    expect(page.asked[1].params!['days']).toContain('09/04/2026');
    expect(page.http.expectOne(place.url).request.body.confirmedDays).toEqual(newer);
  });

  const typed = places.filter((place) => place.field);
  it.each(typed)('leaves the form as it was after a no: $name', async (place) => {
    const page = await openPlan(place.iep);
    page.confirms.answer = false;
    await place.fill(page);
    await place.send(page);
    page.http.expectOne(place.url).flush(...removesDays('2026-04-06'));
    await page.render();
    expect(page.asked).toHaveLength(1);
    page.http.expectNone(place.url);
    const [id, value] = place.field!;
    const field = document.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
    expect(field.value).toBe(value);
    expect(field.closest('form')!.querySelector('[role=alert]')).toBeNull();
    // It can be sent again.
    await place.send(page);
    expect(page.http.expectOne(place.url).request.body).not.toHaveProperty('confirmedDays');
  });

  it('says why a total below the recorded sessions is refused', async () => {
    const [byTotal] = places;
    const page = await openPlan(byTotal.iep);
    await byTotal.fill(page);
    await byTotal.send(page);
    page.http
      .expectOne(byTotal.url)
      .flush({ code: 'iep.sessions.total_below_recorded', recorded: 8 }, conflict);
    await page.render();
    expect(page.asked).toHaveLength(0);
    expect(item(page).querySelector('[role=alert]')!.textContent).toContain(
      'iep.errors.sessions.total_below_recorded',
    );
  });
});
