import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { catalogRoutes } from '../catalog.routes';
import { MAINTAINER, READER, openCatalog } from '../testing/open-catalog';
import { RatingMeaningsPage } from './rating-meanings-page';

const API = '/api/v1/catalog';
const meaning = (id: string, from: number, to: number, extra = {}) => ({
  id,
  from,
  to,
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
  isReviewed: false,
  version: 3,
  ...extra,
});
const scale = (first = {}) => ({
  lowest: 0,
  highest: 10,
  meanings: [
    meaning('none', 0, 0, first),
    meaning('full', 1, 3),
    meaning('partial', 4, 6),
    meaning('reminders', 7, 9),
    meaning('independent', 10, 10, { isReviewed: true }),
  ],
});

describe('RatingMeaningsPage', () => {
  async function open(permissions: string[]) {
    const page = await openCatalog(
      '/catalog/rating-meanings',
      [{ path: 'catalog/rating-meanings', component: RatingMeaningsPage }],
      permissions,
    );
    page.http.expectOne(`${API}/rating-scale`).flush(scale());
    page.harness.detectChanges();
    const put = (id: string) =>
      page.http.expectOne((r) => r.method === 'PUT' && r.url === `${API}/rating-meanings/${id}`);
    const value = (id: string) => page.el.querySelector<HTMLInputElement>(`[id="${id}"]`)!.value;
    return { ...page, put, value };
  }

  it('shows a reader the whole scale without any field to edit', async () => {
    const { el } = await open(READER);
    expect([...el.querySelectorAll('.range')].map((r) => r.textContent!.trim())).toEqual([
      '0',
      '1–3',
      '4–6',
      '7–9',
      '10',
    ]);
    expect(el.textContent).toContain('partial ar');
    expect(el.querySelectorAll('app-tag')).toHaveLength(4);
    expect(el.querySelectorAll('input, button[type="submit"]')).toHaveLength(0);
  });

  it('saves only the changed texts, each with its version, and reads the scale again', async () => {
    const { http, harness, type, submit, put, value } = await open(MAINTAINER);
    type('full-nameAr', ' مساعدة كاملة ');
    submit();
    const request = put('full');
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toEqual({ nameAr: 'مساعدة كاملة', nameEn: 'full en' });
    http.expectNone((r) => r.method === 'PUT');
    request.flush({});

    http.expectOne(`${API}/rating-scale`).flush(scale({ nameAr: 'نص جديد' }));
    harness.detectChanges();
    expect(value('none-nameAr')).toBe('نص جديد');
  });

  it('does not save a meaning without a text in both languages', async () => {
    const { http, el, type, submit } = await open(MAINTAINER);
    type('none-nameEn', ' ');
    submit();
    http.expectNone((r) => r.method === 'PUT');
    expect(el.querySelector('.error')!.textContent).toBe('validation.required');
  });

  it('keeps a refused text with its message, and shows the latest text after a conflict', async () => {
    const { http, harness, el, type, submit, put, value } = await open(MAINTAINER);
    type('none-nameEn', 'mine');
    type('full-nameEn', 'refused');
    submit();
    put('none').flush(
      { code: 'common.concurrency_conflict' },
      { status: 409, statusText: 'Conflict' },
    );
    put('full').flush(
      { code: 'validation.failed', errors: [{ field: 'nameEn', code: 'validation.too_long' }] },
      { status: 400, statusText: 'Bad Request' },
    );
    http.expectOne(`${API}/rating-scale`).flush(scale({ nameEn: 'theirs', version: 4 }));
    harness.detectChanges();

    expect(value('none-nameEn')).toBe('theirs');
    expect(value('full-nameEn')).toBe('refused');
    expect(el.querySelector('.error')!.textContent).toBe('validation.too_long');
  });

  const failure = { status: 503, statusText: 'Service Unavailable' };
  const button = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) =>
      b.textContent!.includes(text),
    );

  it.each([
    ['reader', READER],
    ['maintainer', MAINTAINER],
  ])('tells a %s that the scale could not be loaded, and tries again', async (_, permissions) => {
    const { http, harness, el } = await openCatalog(
      '/catalog/rating-meanings',
      [{ path: 'catalog/rating-meanings', component: RatingMeaningsPage }],
      permissions,
    );
    http.expectOne(`${API}/rating-scale`).flush(null, failure);
    harness.detectChanges();
    expect(el.querySelector('.alert-danger[role="alert"]')!.textContent).toContain(
      'common.loadFailed',
    );
    expect(el.querySelector('form, dl')).toBeNull();

    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    http.expectOne(`${API}/rating-scale`).flush(scale());
    harness.detectChanges();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(el.querySelectorAll('.range')).toHaveLength(5);
  });

  it('keeps a refused text when the scale cannot be read again at first', async () => {
    const { http, harness, el, type, submit, put, value } = await open(MAINTAINER);
    type('full-nameEn', 'refused');
    submit();
    put('full').flush(
      { code: 'validation.failed', errors: [{ field: 'nameEn', code: 'validation.too_long' }] },
      { status: 400, statusText: 'Bad Request' },
    );
    http.expectOne(`${API}/rating-scale`).flush(null, failure);
    harness.detectChanges();
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    http.expectOne(`${API}/rating-scale`).flush(scale());
    harness.detectChanges();
    expect(value('full-nameEn')).toBe('refused');
  });

  it('marks a meaning reviewed, keeps what was typed, and offers no state action', async () => {
    const { http, harness, el, accept, tick, type, value } = await open(MAINTAINER);
    expect(el.textContent).not.toContain('definitions.actions.deactivate');
    expect(button(el, 'definitions.actions.review')).toHaveLength(4);
    type('none-nameEn', 'typed');
    type('full-nameEn', 'typed too');

    button(el, 'definitions.actions.review')[0].click();
    await accept();
    http.expectOne({ method: 'POST', url: `${API}/rating-meanings/none/review` }).flush({});
    await tick();
    const next = scale({ isReviewed: true, version: 4 });
    next.meanings[1] = meaning('full', 1, 3, { nameEn: 'theirs' });
    http.expectOne(`${API}/rating-scale`).flush(next);
    harness.detectChanges();
    expect(button(el, 'definitions.actions.review')).toHaveLength(3);
    expect(value('none-nameEn')).toBe('typed');
    // Someone else changed this one meanwhile: their text is shown, not overwritten later.
    expect(value('full-nameEn')).toBe('theirs');
  });

  it('gives the focus to the title of a meaning once it is reviewed, because its button goes', async () => {
    const { http, harness, el, accept, tick } = await open(MAINTAINER);
    const [, review] = button(el, 'definitions.actions.review');
    review.focus();
    review.click();
    await accept();
    http.expectOne({ method: 'POST', url: `${API}/rating-meanings/full/review` }).flush({});
    await tick();
    const next = scale();
    next.meanings[1] = meaning('full', 1, 3, { isReviewed: true, version: 4 });
    http.expectOne(`${API}/rating-scale`).flush(next);
    harness.detectChanges();
    expect(document.activeElement).toBe(el.querySelectorAll('legend')[1]);
  });

  it('saves and reviews nothing more until the new versions are read, and keeps the focus', async () => {
    const { http, harness, el, type, submit, put } = await open(MAINTAINER);
    const [save] = button(el, 'common.save');
    const [review] = button(el, 'definitions.actions.review');
    const waits = () => [save, review].map((b) => b.getAttribute('aria-disabled'));
    type('full-nameEn', 'first');
    save.focus();
    submit();
    expect(waits()).toEqual(['true', 'true']);
    put('full').flush({});
    harness.detectChanges();
    expect(waits()).toEqual(['true', 'true']);
    expect(document.activeElement).toBe(save);
    type('full-nameEn', 'second');
    submit();
    save.click();
    review.click();
    http.expectNone((r) => r.method !== 'GET');
    expect(document.querySelector('mat-dialog-container')).toBeNull();

    const next = scale();
    next.meanings[1] = meaning('full', 1, 3, { nameEn: 'first', version: 4 });
    http.expectOne(`${API}/rating-scale`).flush(next);
    harness.detectChanges();
    expect(waits()).toEqual([null, null]);
    expect(document.activeElement).toBe(save);
    type('full-nameEn', 'third');
    submit();
    expect(put('full').request.headers.get('If-Match')).toBe('"4"');
  });

  it('keeps a refused text when another meaning is marked reviewed', async () => {
    const { http, harness, el, accept, tick, type, submit, put, value } = await open(MAINTAINER);
    type('full-nameEn', 'refused');
    submit();
    put('full').flush(
      { code: 'validation.failed', errors: [{ field: 'nameEn', code: 'validation.too_long' }] },
      { status: 400, statusText: 'Bad Request' },
    );
    http.expectOne(`${API}/rating-scale`).flush(scale());
    harness.detectChanges();
    button(el, 'definitions.actions.review')[0].click();
    await accept();
    http.expectOne({ method: 'POST', url: `${API}/rating-meanings/none/review` }).flush({});
    await tick();
    http.expectOne(`${API}/rating-scale`).flush(scale({ isReviewed: true, version: 4 }));
    harness.detectChanges();
    expect(value('full-nameEn')).toBe('refused');
  });

  describe('left with changes', () => {
    async function openRouted() {
      const page = await openCatalog(
        '/catalog/rating-meanings',
        [{ path: 'catalog', children: catalogRoutes }],
        MAINTAINER,
      );
      page.http.expectOne(`${API}/rating-scale`).flush(scale());
      await page.tick();
      const leave = async () => {
        void TestBed.inject(Router).navigateByUrl('/catalog/gaps');
        await page.tick();
        await page.tick();
        return document.querySelector('mat-dialog-container');
      };
      return { ...page, leave };
    }

    it('asks first', async () => {
      const { type, leave } = await openRouted();
      type('full-nameEn', 'Mine');
      expect((await leave())!.textContent).toContain('common.unsavedTitle');
      expect(TestBed.inject(Router).url).toBe('/catalog/rating-meanings');
    });

    it('asks nothing when what was typed is what was there', async () => {
      const { type, submit, leave } = await openRouted();
      type('full-nameEn', 'full en ');
      submit();
      expect(await leave()).toBeNull();
    });
  });

  it('shows that the scale is loading', async () => {
    const { el } = await openCatalog(
      '/catalog/rating-meanings',
      [{ path: 'catalog/rating-meanings', component: RatingMeaningsPage }],
      READER,
    );
    expect(el.querySelector('app-skeleton')).not.toBeNull();
  });

  it('gives a reader no review action, and the history only with the audit permission', async () => {
    const reader = await open(READER);
    expect(button(reader.el, 'definitions.actions.review')).toHaveLength(0);
    expect(button(reader.el, 'audit.history')).toHaveLength(0);
  });

  it('offers no history any more once the API refused one', async () => {
    const { http, harness, el } = await open([...READER, 'audit.view']);
    button(el, 'audit.history')[1].click();
    harness.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush(null, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();
    expect(button(el, 'audit.history')).toHaveLength(0);
    expect(el.querySelector('app-load-failed')).toBeNull();
  });

  it('shows the history of one meaning, with its old and new text', async () => {
    const { http, harness, el } = await open([...READER, 'audit.view']);
    button(el, 'audit.history')[1].click();
    harness.detectChanges();
    const request = http.expectOne((r) => r.url === '/api/v1/audit');
    expect(request.request.params.get('entityId')).toBe('full');
    request.flush({
      items: [
        {
          id: 'r1',
          timestamp: '2026-12-25T10:00:00Z',
          action: 'Update',
          entityName: 'ReferenceDefinition',
          entityId: 'full',
          userEmail: 'layla@example.test',
          oldValues: { NameEn: 'Old' },
          newValues: { NameEn: 'New' },
          changedColumns: ['NameEn'],
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 1,
    });
    harness.detectChanges();
    expect([...el.querySelectorAll('.changes bdi')].map((b) => b.textContent)).toEqual([
      'Old',
      'New',
    ]);
  });
});
