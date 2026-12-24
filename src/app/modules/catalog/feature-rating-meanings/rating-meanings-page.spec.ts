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
});
