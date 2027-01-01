import { NotificationService } from '@core';
import { TestBed } from '@angular/core/testing';
import { catalogRoutes } from '../catalog.routes';
import { MAINTAINER, READER, detailsOf, listItem, openCatalog } from '../testing/open-catalog';

const FORMS = '/api/v1/catalog/session-forms';
const FORM = `${FORMS}/f1`;
const T = 'catalog.sessionForms';

const question = (id: string, en: string) => ({
  id,
  text: { ar: `نص ${en}`, en },
  timing: 'BeforeSession',
  required: true,
});
const asks = (...questions: string[]) => ({
  questions: questions.map((q) => question(q, q)),
  requiredAttachments: [{ id: 'a1', fileKind: 'Video' }],
});
const version = (number: number, reachesActiveIeps: boolean, ...questions: string[]) => ({
  number,
  publishedAt: `2026-12-0${number}T10:00:00Z`,
  publishedByName: 'Layla',
  publishedByNameEn: null,
  reachesActiveIeps,
  appliedAt: null,
  appliedByName: null,
  appliedByNameEn: null,
  ...asks(...questions),
});
type Version = ReturnType<typeof version>;

interface Form {
  draft: string[];
  changed: boolean;
  versions: Version[];
  activeIeps?: number;
  etag?: number;
}

async function open(form: Form, permissions = MAINTAINER) {
  const page = await openCatalog(
    '/catalog/session-forms/f1',
    [{ path: 'catalog', children: catalogRoutes }],
    permissions,
  );
  const render = async () => {
    page.harness.detectChanges();
    await page.harness.fixture.whenStable();
    page.harness.detectChanges();
  };
  /** Answers what the page reads: the entry, and after it the versions. */
  const answer = async ({ draft, changed, versions, activeIeps = 3, etag = 7 }: Form) => {
    await render();
    page.http
      .expectOne((r) => r.method === 'GET' && r.url === FORM)
      .flush(
        detailsOf('f1', 'session_form', {
          attributes: { discipline: 'slt', ...asks(...draft) },
          version: etag,
        }),
      );
    page.http.match(`${FORM}/usage`).forEach((r) => !r.cancelled && r.flush([]));
    await render();
    page.http
      .expectOne(`${FORM}/versions`)
      .flush({ hasUnpublishedChanges: changed, activeIeps, versions });
    await render();
  };
  await answer(form);
  const state = () => page.el.querySelector('app-session-form-state')!;
  const buttons = () => [...state().querySelectorAll('button')].map((b) => b.textContent!.trim());
  const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
  const press = async (key: string, within: Element = state()) => {
    [...within.querySelectorAll('button')].find((b) => b.textContent!.includes(key))!.click();
    await render();
  };
  return {
    ...page,
    render,
    answer,
    state,
    buttons,
    dialog,
    press,
    /** Presses the button that sends, and answers with the one request that goes out. */
    send: async (key: string, url: string) => {
      await press(key, dialog()!);
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await render();
      return page.http.expectOne({ method: 'POST', url: `${FORM}/${url}` });
    },
    choose: async (option: string) => {
      [...dialog()!.querySelectorAll('mat-radio-button')]
        .find((r) => r.textContent!.includes(option))!
        .querySelector('input')!
        .click();
      await render();
    },
    openTab: async (key: string) => {
      [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
        .find((t) => t.textContent!.includes(key))!
        .click();
      await render();
    },
  };
}

const read = (within: Element) =>
  [...within.querySelectorAll('p[lang="en"]')].map((p) => p.textContent!.trim());

const NEVER: Form = { draft: ['Calm?'], changed: true, versions: [], activeIeps: 0 };
const CHANGED: Form = {
  draft: ['Calm?', 'Hungry?'],
  changed: true,
  versions: [version(2, true, 'Calm?'), version(1, true, 'Slept?')],
};
const NEW_ONLY: Form = {
  draft: ['Calm?'],
  changed: false,
  versions: [version(2, false, 'Calm?'), version(1, true, 'Slept?')],
};
const PUBLISHED: Form = { ...NEW_ONLY, versions: [version(2, true, 'Calm?')] };

describe('how a session form stands, on its page', () => {
  it.each([
    ['never published', NEVER, ['marks.neverPublished', 'state.neverPublished'], ['publish']],
    [
      'changed since',
      CHANGED,
      ['marks.changed', 'state.published', 'state.changed'],
      ['publish', 'discard'],
    ],
    ['published for new IEPs only', NEW_ONLY, ['state.published', 'state.newOnly'], ['apply']],
    ['published as it is', PUBLISHED, ['state.published'], []],
  ])('%s', async (_, form, texts, actions) => {
    const page = await open(form);
    const said = [...page.state().textContent!.matchAll(/sessionForms\.((marks|state)\.\w+)/g)];
    expect(said.map((m) => m[1])).toEqual(texts);
    expect(page.buttons()).toEqual(actions.map((a) => `${T}.${a}.action`));
  });

  it('shows the published version beside the Draft, and the earlier versions to read', async () => {
    const page = await open(CHANGED);
    await page.openTab(`${T}.content`);
    expect(read(page.el.querySelector('.published')!)).toEqual(['Calm?']);
    expect(read(page.el.querySelector('.draft')!)).toEqual(['Calm?', 'Hungry?']);
    page.el.querySelector<HTMLElement>('mat-expansion-panel-header')!.click();
    await page.render();
    expect(read(page.el.querySelector('mat-expansion-panel')!)).toEqual(['Slept?']);
    expect(page.el.querySelector('mat-expansion-panel bdi')!.textContent).toBe('Layla');
  });

  it('shows a reader the same, the Draft included, and nothing to press', async () => {
    const page = await open({ ...CHANGED, versions: [version(2, false, 'Calm?')] }, READER);
    expect(page.state().textContent).toContain(`${T}.marks.changed`);
    expect(page.buttons()).toEqual([]);
    await page.openTab(`${T}.content`);
    expect(read(page.el.querySelector('.published')!)).toEqual(['Calm?']);
    expect(read(page.el.querySelector('.draft')!)).toEqual(['Calm?', 'Hungry?']);
    expect(page.el.querySelector('app-session-form-content-tab button')).toBeNull();
  });

  it('says when it could not be read, and reads it again', async () => {
    const page = await open(PUBLISHED);
    await page.press('definitions.actions.deactivate', page.el);
    const sent = await (async () => {
      await page.accept();
      return page.http.expectOne(`${FORM}/deactivate`);
    })();
    sent.flush(detailsOf('f1', 'session_form'));
    await page.tick();
    await page.render();
    page.http
      .expectOne((r) => r.method === 'GET' && r.url === FORM)
      .flush(detailsOf('f1', 'session_form'));
    await page.render();
    await page.openTab(`${T}.content`);
    page.http
      .expectOne(`${FORM}/versions`)
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await page.render();
    expect(page.buttons()).toEqual(['common.retry']);

    // The tab says so too, in one line: the way to try again is above it.
    const tab = page.el.querySelector('app-session-form-content-tab')!;
    expect(tab.textContent!.trim()).toBe('common.loadFailed');
    expect(tab.querySelector('button, [role="alert"]')).toBeNull();

    await page.press('common.retry');
    expect(tab.querySelector('app-skeleton')).not.toBeNull();
    page.http
      .expectOne(`${FORM}/versions`)
      .flush({ hasUnpublishedChanges: true, activeIeps: 0, versions: [] });
    await page.render();
    expect(page.buttons()).toEqual([`${T}.publish.action`]);
  });
});

describe('publishing a session form', () => {
  it.each([
    ['newOnly', false],
    ['alsoActive', true],
  ])('asks who gets it, and sends the choice: %s', async (option, reachesActiveIeps) => {
    const page = await open(CHANGED);
    await page.press(`${T}.publish.action`);
    const dialog = page.dialog()!;
    expect(dialog.textContent).toContain(`${T}.publish.active`);
    expect(dialog.querySelector('input:checked')).toBeNull();

    // Without a choice it says what is missing, and nothing goes out.
    await page.press(`${T}.publish.action`, dialog);
    expect(dialog.querySelector('.error')!.textContent!.trim()).toBe('validation.required');
    page.http.expectNone((r) => r.method === 'POST');

    await page.choose(`publish.${option}`);
    const sent = await page.send(`${T}.publish.action`, 'publish');
    expect(sent.request.body).toEqual({ reachesActiveIeps });
    expect(sent.request.headers.get('If-Match')).toBe('"7"');
    sent.flush(detailsOf('f1', 'session_form'));

    await page.answer({
      ...PUBLISHED,
      versions: [version(3, reachesActiveIeps, 'Calm?', 'Hungry?')],
    });
    expect(page.buttons()).toEqual(reachesActiveIeps ? [] : [`${T}.apply.action`]);
    expect(document.activeElement).toBe(page.state().querySelector('.state'));
  });

  it('still asks when no Active IEP has the form, and says so', async () => {
    const page = await open(NEVER);
    await page.press(`${T}.publish.action`);
    expect(page.dialog()!.textContent).toContain(`${T}.publish.noneActive`);
    expect(page.dialog()!.querySelectorAll('mat-radio-button')).toHaveLength(2);
    await page.press('common.cancel', page.dialog()!);
    page.http.expectNone((r) => r.method === 'POST');
  });

  it('that somebody else was before reads the form again, says so, and publishes nothing', async () => {
    const page = await open(CHANGED);
    await page.press(`${T}.publish.action`);
    await page.choose('publish.newOnly');
    const sent = await page.send(`${T}.publish.action`, 'publish');
    sent.flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await page.answer({ ...CHANGED, draft: ['Theirs?'], etag: 8 });
    expect(page.state().querySelector('[role="alert"]')!.textContent).toContain(`${T}.conflict`);
    await page.openTab(`${T}.content`);
    expect(read(page.el.querySelector('.draft')!)).toEqual(['Theirs?']);

    // The next try is over what is shown now.
    await page.press(`${T}.publish.action`);
    await page.choose('publish.newOnly');
    const again = await page.send(`${T}.publish.action`, 'publish');
    expect(again.request.headers.get('If-Match')).toBe('"8"');
    expect(page.state().querySelector('[role="alert"]')).toBeNull();
  });

  it('that the API refuses for another reason says why', async () => {
    const page = await open(CHANGED);
    const error = vi.spyOn(TestBed.inject(NotificationService), 'error');
    await page.press(`${T}.publish.action`);
    await page.choose('publish.newOnly');
    const sent = await page.send(`${T}.publish.action`, 'publish');
    sent.flush(
      { code: 'catalog.session_forms.nothing_to_publish' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(error.mock.calls[0][0]).toBe('catalog.errors.session_forms.nothing_to_publish');
    await page.answer(PUBLISHED);
    expect(page.buttons()).toEqual([]);
  });
});

describe('the other two actions on a session form', () => {
  it.each([
    ['discard', CHANGED, 'discard.message', 'discard-draft'],
    ['apply', NEW_ONLY, 'apply.message', 'versions/2/apply-to-active'],
    ['apply', { ...NEW_ONLY, activeIeps: 0 }, 'apply.noneActive', 'versions/2/apply-to-active'],
  ])('ask first: %s', async (action, form, message, url) => {
    const page = await open(form);
    await page.press(`${T}.${action}.action`);
    expect(page.dialog()!.textContent).toContain(`${T}.${message}`);
    page.http.expectNone((r) => r.method === 'POST');

    const sent = await page.send(`${T}.${action}.action`, url);
    expect(sent.request.headers.get('If-Match')).toBe('"7"');
    sent.flush(detailsOf('f1', 'session_form'));
    await page.answer(PUBLISHED);
    expect(page.buttons()).toEqual([]);
  });

  it('do nothing without the confirmation', async () => {
    const page = await open(CHANGED);
    await page.press(`${T}.discard.action`);
    await page.press('common.cancel', page.dialog()!);
    page.http.expectNone((r) => r.method === 'POST');
  });
});

describe('the history of a session form', () => {
  it('names who a version is for, when it was published and when it was applied', async () => {
    const page = await open(PUBLISHED, [...READER, 'audit.view']);
    await page.openTab('audit.history');
    const row = (action: string, oldValues: object | null, newValues: object) => ({
      id: action,
      timestamp: '2026-12-25T10:00:00Z',
      action,
      entityName: 'SessionFormVersion',
      entityId: 'f1,2',
      module: 'catalog',
      userId: 'u1',
      userEmail: 'layla@example.test',
      oldValues,
      newValues,
      changedColumns: Object.keys(newValues),
    });
    const applied = { AppliedAt: '2026-12-25T10:00:00Z', AppliedBy: 'u1' };
    page.http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush({
        items: [
          row(
            'Update',
            { ReachesActiveIeps: false, AppliedAt: null, AppliedBy: null },
            { ReachesActiveIeps: true, ...applied },
          ),
          row('Create', null, {
            SessionFormId: 'f1',
            Number: 2,
            ReachesActiveIeps: false,
            PublishedAt: '2026-12-24T10:00:00Z',
            PublishedBy: 'u1',
          }),
        ],
        page: 1,
        pageSize: 10,
        totalCount: 2,
      });
    await page.render();
    const changes = [...page.el.querySelectorAll('app-audit-table .changes li')].map((c) =>
      [...c.querySelectorAll('strong, .muted > app-sentence')].map((part) =>
        part.textContent!.trim(),
      ),
    );
    expect(changes).toEqual([
      [`${T}.changes.reaches`, `${T}.publish.newOnly.label`, `${T}.publish.alsoActive.label`],
      ['catalog.checklists.versionLabel', '2'],
      [`${T}.changes.reaches`, `${T}.publish.newOnly.label`],
    ]);
    expect(page.el.querySelector('app-audit-table')!.textContent).toContain('layla@example.test');
  });
});

describe('the marks of the session forms that are not published as they are', () => {
  const DRAFTS = [
    { id: 'f1', isPublished: false },
    { id: 'f2', isPublished: true },
  ];
  const MARKS = [`${T}.marks.neverPublished`, `${T}.marks.changed`, undefined];
  const routes = [{ path: 'catalog', children: catalogRoutes }];
  const marksIn = (el: Element) =>
    [...el.querySelectorAll('tbody tr')].map((r) => r.querySelector('.mark')?.textContent!.trim());

  it('stand in their list, from one request', async () => {
    const page = await openCatalog('/catalog/session-forms', routes, READER);
    (await page.requestTo(FORMS)).flush({
      items: ['f1', 'f2', 'f3'].map((id) => listItem(id, 'session_form')),
      page: 1,
      pageSize: 20,
      totalCount: 3,
    });
    page.http.expectOne(`${FORMS}/drafts`).flush(DRAFTS);
    await page.tick();
    expect(marksIn(page.el)).toEqual(MARKS);
  });

  it('stand in the standard set', async () => {
    const page = await openCatalog('/catalog/standard-set', routes, READER);
    page.http.expectOne('/api/v1/catalog/standard-set').flush({
      kinds: [
        {
          type: 'catalog.session_form',
          segment: 'session-forms',
          entries: ['f1', 'f2', 'f3'].map((id) => listItem(id, 'session_form')),
        },
      ],
    });
    page.http.expectOne(`${FORMS}/drafts`).flush(DRAFTS);
    await page.tick();
    await page.tick();
    expect(marksIn(page.el)).toEqual(MARKS);
  });

  it('stand on the tab of a category that is linked to them', async () => {
    const page = await openCatalog('/catalog/medical-categories/c1', routes, READER);
    const category = '/api/v1/catalog/medical-categories/c1';
    page.http.expectOne(category).flush(detailsOf('c1', 'medical_category'));
    page.http.expectOne(`${category}/usage`).flush([]);
    page.http.expectOne(`${category}/links`).flush({
      kinds: [
        {
          type: 'catalog.session_form',
          segment: 'session-forms',
          entries: ['f1', 'f2', 'f3'].map((id) => ({
            ...listItem(id, 'session_form'),
            isInherited: false,
          })),
        },
      ],
      warnings: [],
    });
    page.http.expectOne(`${FORMS}/drafts`).flush(DRAFTS);
    await page.tick();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((t) => t.textContent!.includes('catalog_session_form'))!
      .click();
    await page.tick();
    await page.tick();
    expect(marksIn(page.el)).toEqual(MARKS);
  });

  it('are missing when they cannot be read, and the list stays', async () => {
    const page = await openCatalog('/catalog/session-forms', routes, READER);
    (await page.requestTo(FORMS)).flush({
      items: [listItem('f1', 'session_form')],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    page.http
      .expectOne(`${FORMS}/drafts`)
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await page.tick();
    expect(marksIn(page.el)).toEqual([undefined]);
  });
});
