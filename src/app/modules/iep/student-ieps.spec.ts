import { IEP_STUDENT_LINKS } from './iep.extensions';
import { summary } from './testing/iep-data';
import { API, openIep } from './testing/open-iep';

const LIST = `${API}/students/s1/ieps`;

describe("the student's IEPs", () => {
  it('lists each with its status, age range and template, and links to its page', async () => {
    const page = await openIep('/iep/students/s1');
    page.http
      .expectOne(LIST)
      .flush([summary, { ...summary, id: 'i0', status: 'Completed', ageRange: null }]);
    await page.render();
    const [first, second] = page.el.querySelectorAll('.card');
    expect(first.querySelector('a')!.getAttribute('href')).toBe('/iep/ieps/i1');
    expect(first.textContent).toContain('iep.statuses.Draft');
    expect(first.textContent).toContain('24/03/2026');
    expect(first.textContent).toContain('Early years template');
    expect(second.textContent).toContain('iep.statuses.Completed');
    expect(second.textContent).toContain('iep.setUp.noRange');
    // It is a date to activate a Draft by.
    expect(second.textContent).not.toContain('iep.activateBy');
  });

  it('says how an IEP comes to be when there is none', async () => {
    const page = await openIep('/iep/students/s1');
    page.http.expectOne(LIST).flush([]);
    await page.render();
    expect(page.el.textContent).toContain('iep.list.empty');
    expect(page.el.textContent).toContain('iep.list.emptyHint');
  });

  it('says so to someone who may not read them, and offers no second try', async () => {
    const page = await openIep('/iep/students/s1');
    page.http
      .expectOne(LIST)
      .flush({ code: 'iep.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(page.el.textContent).toContain('iep.errors.students.not_found');
    expect(page.button('common.retry')).toBeUndefined();
  });

  it('can be tried again when the list could not be loaded', async () => {
    const page = await openIep('/iep/students/s1');
    page.http.expectOne(LIST).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    page.http.expectOne(LIST).flush([summary]);
    await page.render();
    expect(page.el.querySelectorAll('.card')).toHaveLength(1);
  });

  it('is what the link on the student file opens', () => {
    expect(IEP_STUDENT_LINKS[0].route('s1')).toBe('/iep/students/s1');
  });
});
