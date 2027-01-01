import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { catalogRoutes } from '../catalog.routes';
import { OwnTextItem } from '../data-access/catalog.api';
import { MAINTAINER, READER, openCatalog, summary } from '../testing/open-catalog';

const API = '/api/v1/catalog/own-text';
const DIALOG = 'mat-dialog-container';

const written = {
  performance: { ar: 'يحكي قصة قصيرة', en: 'Tells a short story' },
  condition: { ar: 'أمام زملائه', en: 'In front of classmates' },
  criterion: { ar: 'في 4 من 5 محاولات', en: 'In 4 of 5 trials' },
};

const waiting = (id: string, extra: Partial<OwnTextItem> = {}): OwnTextItem => ({
  id,
  iepId: 'iep-77',
  approvedAt: '2026-12-20T09:00:00Z',
  wording: written,
  skillItem: {
    id: 'i1',
    code: 'STORY',
    nameAr: 'رواية القصص',
    nameEn: 'Story telling',
    type: 'Rating',
    skillArea: { id: 'a1', code: 'LANG', nameAr: 'اللغة', nameEn: 'Language' },
    domain: { id: 'd1', code: 'EL', nameAr: 'اللغة التعبيرية', nameEn: 'Expressive language' },
  },
  ...extra,
});

describe('OwnTextPage', () => {
  async function open(
    items: OwnTextItem[] = [waiting('w1')],
    totalCount = items.length,
    query = '',
  ) {
    const page = await openCatalog(
      `/catalog/own-text${query}`,
      [{ path: 'catalog', children: catalogRoutes }],
      MAINTAINER,
    );
    const { harness, http, el } = page;
    const stable = async () => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const flushList = async (rows: OwnTextItem[], total = rows.length) => {
      await stable();
      const request = http.expectOne((r) => r.url === API);
      request.flush({ items: rows, page: 1, pageSize: 20, totalCount: total });
      await stable();
      return request.request;
    };
    const first = await flushList(items, totalCount);
    const decide = async (action: 'addAsIs' | 'editAndAdd' | 'keep', row = 0) => {
      const cells = el.querySelectorAll('tbody tr')[row];
      cells.querySelector<HTMLButtonElement>(`button[data-decision="${action}"]`)!.click();
      await stable();
    };
    const dialog = () => document.querySelector<HTMLElement>(DIALOG)!;
    const submit = async () => {
      dialog().querySelector('form')!.dispatchEvent(new Event('submit'));
      await stable();
    };
    const decision = (id: string) =>
      http.expectOne({ method: 'POST', url: `${API}/${id}/decision` });
    const closed = async () => {
      for (let i = 0; i < 100 && document.querySelector(DIALOG); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      await stable();
    };
    return { ...page, first, stable, flushList, decide, dialog, submit, decision, closed };
  }
  type Page = Awaited<ReturnType<typeof open>>;

  /** Picks the goal the way a person does: open the list, click the option. */
  async function chooseGoal(page: Page, id = 'g1') {
    const search = page.dialog().querySelector<HTMLInputElement>('#goalId')!;
    search.focus();
    search.dispatchEvent(new Event('focusin'));
    const request = await page.requestTo('/api/v1/catalog/goals/lookup');
    request.flush([summary(id, 'goal')]);
    await page.stable();
    document.querySelector<HTMLElement>(`mat-option [data-code], mat-option[data-code]`)!.click();
    await page.stable();
    return request.request.params;
  }

  const fill = (page: Page, id: string, value: string) => {
    const input = page.dialog().querySelector<HTMLTextAreaElement>(`[id="${id}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('shows the wording, the skill item, the approval date and how many wait, with no link to the IEP', async () => {
    const { el, first } = await open([waiting('w1')], 41);
    expect(first.params.get('page')).toBe('1');
    const row = el.querySelector('tbody tr')!;
    for (const part of Object.values(written)) {
      expect(row.textContent).toContain(part.ar);
      expect(row.textContent).toContain(part.en);
    }
    expect(row.querySelector('a[href="/catalog/skill-items/i1"]')!.textContent).toContain(
      'رواية القصص',
    );
    expect(row.textContent).toContain('2026');
    expect(el.textContent).not.toContain('iep-77');
    expect(el.querySelector('.waiting')!.textContent).toContain('catalog.ownText.waiting');
    expect([...row.querySelectorAll('button')].map((b) => b.dataset['decision'])).toEqual([
      'addAsIs',
      'editAndAdd',
      'keep',
    ]);
  });

  it.each(['addAsIs', 'editAndAdd'] as const)(
    'names the skill item in the title of the dialog: %s',
    async (decision) => {
      const page = await open();
      await page.decide(decision);
      const title = page.dialog().querySelector('[mat-dialog-title]')!;
      expect(title.textContent.replace(/\s+/g, ' ').trim()).toBe(
        `catalog.ownText.${decision} · رواية القصص`,
      );
    },
  );

  it('adds a text as it is under the goal that was picked, and takes it off the list', async () => {
    const page = await open();
    await page.decide('addAsIs');
    expect(page.dialog().textContent).toContain(written.performance.ar);
    expect(page.dialog().querySelector('textarea')).toBeNull();
    await page.submit();
    page.http.expectNone((r) => r.method === 'POST');
    expect(page.dialog().textContent).toContain('validation.required');

    const asked = await chooseGoal(page);
    // Only the goals of the skill item's own domain are offered.
    expect(asked.get('parentId')).toBe('d1');
    await page.submit();
    const request = page.decision('w1');
    expect(request.request.body).toEqual({ decision: 'AddAsIs', goalId: 'g1' });
    request.flush({ objectiveId: 'o9' });
    await page.closed();
    await page.flushList([]);
    expect(page.el.querySelector('tbody')!.textContent).toContain('catalog.ownText.empty');
  });

  it('adds an edited text, starting from the wording that was written', async () => {
    const page = await open();
    await page.decide('editAndAdd');
    await chooseGoal(page);
    fill(page, 'performance-en', '');
    await page.submit();
    page.http.expectNone((r) => r.method === 'POST');
    fill(page, 'performance-en', ' Tells a story of three events ');
    await page.submit();
    const request = page.decision('w1');
    expect(request.request.body).toEqual({
      decision: 'EditAndAdd',
      goalId: 'g1',
      wording: {
        ...written,
        performance: { ar: written.performance.ar, en: 'Tells a story of three events' },
      },
    });
  });

  it('shows what the API refuses at its field, and keeps what was typed', async () => {
    const page = await open();
    await page.decide('editAndAdd');
    await chooseGoal(page);
    await page.submit();
    page.decision('w1').flush(
      {
        code: 'validation.failed',
        errors: [
          { field: 'goalId', code: 'catalog.objectives.parent_inactive' },
          { field: 'wording.condition.en', code: 'validation.too_long' },
          { field: 'links.skillItems', code: 'catalog.objectives.link_inactive' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await page.stable();
    const alerts = [...page.dialog().querySelectorAll('[role="alert"]')].map((a) =>
      a.textContent!.trim(),
    );
    expect(alerts).toEqual([
      'definitions.errors.link_inactive',
      'definitions.errors.parent_inactive',
      'validation.too_long',
    ]);
    expect(page.dialog().querySelector<HTMLTextAreaElement>('[id="condition-en"]')!.value).toBe(
      written.condition.en,
    );
  });

  it('keeps a text on its IEP only after a confirmation, and adds nothing', async () => {
    const page = await open();
    await page.decide('keep');
    expect(page.dialog().textContent).toContain('catalog.ownText.keepMessage');
    page.http.expectNone((r) => r.method === 'POST');
    await page.accept();
    const request = page.decision('w1');
    expect(request.request.body).toEqual({ decision: 'KeepOnIepOnly' });
    request.flush({ objectiveId: null });
    await page.tick();
    await page.flushList([]);
  });

  it.each([
    ['one language', { ...written, condition: { ar: 'أمام زملائه', en: null } }],
    ['too long', { ...written, performance: { ar: 'ا'.repeat(201), en: 'Tells' } }],
  ])('needs an edit before a text can join: %s', async (_, wording) => {
    const page = await open([waiting('w1', { wording })]);
    const asIs = page.el.querySelector<HTMLButtonElement>('button[data-decision="addAsIs"]')!;
    expect(asIs.disabled).toBe(true);
    expect(page.el.querySelector(`[id="${asIs.getAttribute('aria-describedby')}"]`)!.textContent)
      // The reason is written next to the button.
      .toContain('catalog.ownText.needsEditing');
    await page.decide('editAndAdd');
    expect(page.dialog()).not.toBeNull();
  });

  it('opens no decision while one is sent or the list is read again, and keeps the focus', async () => {
    const page = await open([waiting('w1'), waiting('w2')]);
    const tooLong = { ...written, performance: { ar: 'ا'.repeat(201), en: 'Tells' } };
    const buttons = (index: number) => {
      const row = page.el.querySelectorAll('tbody tr')[index];
      return [...row.querySelectorAll<HTMLButtonElement>('button[data-decision]')];
    };
    const expectWaiting = async () => {
      expect(buttons(1).map((b) => b.getAttribute('aria-disabled'))).toEqual([
        ...['true', 'true', 'true'],
      ]);
      for (const b of buttons(1)) b.click();
      await page.stable();
      expect(page.dialog()).toBeNull();
    };
    await page.decide('keep');
    await page.accept();
    await page.stable();
    const [, edit] = buttons(1);
    edit.focus();
    await expectWaiting();
    page.decision('w1').flush({ objectiveId: null });
    await page.stable();
    await expectWaiting();

    await page.flushList([waiting('w2'), waiting('w3', { wording: tooLong })]);
    expect(document.activeElement).toBe(edit);
    expect(buttons(0).map((b) => b.getAttribute('aria-disabled'))).toEqual([null, null, null]);
    // Its own reason not to be offered still counts.
    expect(buttons(1).map((b) => b.disabled)).toEqual([true, false, false]);
    edit.click();
    await page.stable();
    expect(page.dialog()).not.toBeNull();
  });

  it('gives the focus to the next text once one is decided, and to the title of the page after the last one', async () => {
    const page = await open([waiting('w1'), waiting('w2')]);
    const keep = async (id: string) => {
      page.el.querySelector<HTMLElement>('button[data-decision="keep"]')!.focus();
      await page.decide('keep');
      await page.accept();
      page.decision(id).flush({ objectiveId: null });
      await page.tick();
    };
    await keep('w1');
    const tooLong = { ...written, performance: { ar: 'ا'.repeat(201), en: 'Tells' } };
    await page.flushList([waiting('w2', { wording: tooLong })]);
    // "Add as it is" is not offered for this one, so it cannot have the focus.
    expect(document.activeElement).toBe(
      page.el.querySelector('tbody button[data-decision="editAndAdd"]'),
    );
    await keep('w2');
    await page.flushList([]);
    expect(document.activeElement).toBe(page.el.querySelector('h1'));
  });

  it('reads the list again when someone else decided first', async () => {
    const page = await open();
    await page.decide('keep');
    await page.accept();
    page
      .decision('w1')
      .flush({ code: 'catalog.own_text.already_decided' }, { status: 409, statusText: 'Conflict' });
    await page.tick();
    await page.flushList([]);
  });

  it('closes the form when someone else decided first', async () => {
    const page = await open();
    await page.decide('addAsIs');
    await chooseGoal(page);
    await page.submit();
    page
      .decision('w1')
      .flush({ code: 'catalog.own_text.already_decided' }, { status: 409, statusText: 'Conflict' });
    await page.closed();
    expect(page.dialog()).toBeNull();
    await page.flushList([]);
  });

  it('goes back a page when the last text of a page was decided', async () => {
    const page = await open([waiting('w1')], 21);
    page.harness.fixture.debugElement
      .query(By.css('app-data-table'))
      .triggerEventHandler('pageChange', { page: 2, pageSize: 20 });
    const second = await page.flushList([], 20);
    expect(second.params.get('page')).toBe('2');
    const back = await page.flushList([waiting('w1')], 20);
    expect(back.params.get('page')).toBe('1');
  });

  it('keeps the page of the list in the address', async () => {
    const page = await open([waiting('w1')], 120, '?page=2&pageSize=50');
    expect(page.first.params.get('page')).toBe('2');
    expect(page.first.params.get('pageSize')).toBe('50');
    const turn = async (query: object) => {
      page.harness.fixture.debugElement
        .query(By.css('app-data-table'))
        .triggerEventHandler('pageChange', query);
      await page.flushList([waiting('w1')], 120);
      return TestBed.inject(Router).url;
    };
    expect(await turn({ page: 3, pageSize: 20 })).toBe('/catalog/own-text?page=3');
    expect(await turn({ page: 1, pageSize: 20 })).toBe('/catalog/own-text');
  });

  describe('left while a text is being edited', () => {
    const at = () => TestBed.inject(Router).url;
    const dialogs = () => [...document.querySelectorAll<HTMLElement>(DIALOG)];
    const leave = async (page: Page) => {
      void TestBed.inject(Router).navigateByUrl('/catalog/gaps');
      await page.tick();
      await page.tick();
    };

    it('asks first, and keeps the edit when the answer is no', async () => {
      const page = await open();
      await page.decide('editAndAdd');
      fill(page, 'performance-en', 'Mine');
      await leave(page);
      expect(dialogs()).toHaveLength(2);
      expect(dialogs()[1].textContent).toContain('common.unsavedTitle');
      dialogs()[1].querySelector<HTMLElement>('mat-dialog-actions button')!.click();
      await page.tick();
      expect(at()).toBe('/catalog/own-text');
      expect(page.dialog().querySelector<HTMLTextAreaElement>('#performance-en')!.value).toBe(
        'Mine',
      );
    });

    it('closes an untouched form and goes', async () => {
      const page = await open();
      await page.decide('editAndAdd');
      await leave(page);
      await page.closed();
      expect(dialogs()).toHaveLength(0);
      await vi.waitFor(() => expect(at()).toBe('/catalog/gaps'), { timeout: 4000 });
    });

    it('does not lose an edit to the Escape key', async () => {
      const page = await open();
      await page.decide('editAndAdd');
      fill(page, 'performance-en', 'Mine');
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      await page.stable();
      expect(dialogs()).toHaveLength(1);
    });
  });

  it('says that the list could not be loaded, and tries again', async () => {
    const page = await open();
    page.harness.fixture.debugElement
      .query(By.css('app-data-table'))
      .triggerEventHandler('pageChange', { page: 2, pageSize: 20 });
    await page.stable();
    page.http
      .expectOne((r) => r.url === API)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await page.stable();
    expect(page.el.querySelector('app-data-table')).toBeNull();
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await page.flushList([waiting('w1')]);
    expect(page.el.querySelector('tbody')!.textContent).toContain(written.performance.ar);
  });

  it('is closed to a reader', async () => {
    const refused = await openCatalog(
      '/catalog/own-text',
      [{ path: 'catalog', children: catalogRoutes }],
      READER,
    );
    expect(refused.el.textContent).toContain('forbidden');
  });

  it.each([
    ['a reader', READER, false],
    ['the maintainer', MAINTAINER, true],
  ])('is on the first page of the catalog for %s: %s', async (_, permissions, shown) => {
    const { el } = await openCatalog(
      '/catalog',
      [{ path: 'catalog', children: catalogRoutes }],
      permissions,
    );
    expect(el.querySelector('li a[href="/catalog/goals"]')).not.toBeNull();
    expect(el.querySelector('li a[href="/catalog/objectives"]')).not.toBeNull();
    expect(el.querySelector('li a[href="/catalog/own-text"]') !== null).toBe(shown);
  });
});
