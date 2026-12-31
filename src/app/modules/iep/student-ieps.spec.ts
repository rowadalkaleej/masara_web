import { TestBed } from '@angular/core/testing';
import { expectFocusWaitsOn } from '@shared/testing';
import { IEP_STUDENT_LINKS } from './iep.extensions';
import { draft, summary } from './testing/iep-data';
import { API, TEAM, openIep, readOnlyTeam } from './testing/open-iep';
import { arrivedAt } from './testing/page-actions';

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

  it('names the student under its title, and does without the name when it cannot be read', async () => {
    const page = await openIep('/iep/students/s1');
    const title = () => page.el.querySelector('h1')!.textContent!.trim();
    const subtitle = () => page.el.querySelector('header p')?.textContent?.trim();
    page.http.expectOne(LIST).flush([summary]);
    expect(title()).toBe('iep.list.title');
    expect(subtitle()).toBeUndefined();
    page.http.expectOne(TEAM).flush({ ...readOnlyTeam, student: draft.student });
    await page.render();
    expect(title()).toBe('iep.list.title');
    expect(subtitle()).toMatch(/^Reem · .*RA-1/);
    TestBed.resetTestingModule();

    const nameless = await openIep('/iep/students/s1');
    nameless.http.expectOne(LIST).flush([summary]);
    nameless.http.expectOne(TEAM).flush(null, { status: 503, statusText: 'Unavailable' });
    await nameless.render();
    expect(nameless.el.querySelector('h1')!.textContent).toContain('iep.list.title');
    expect(nameless.el.querySelector('[role=alert]')).toBeNull();
    expect(nameless.el.querySelectorAll('.card')).toHaveLength(1);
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

  describe('after a cancelled IEP', () => {
    const cancelled = { ...summary, status: 'Cancelled', canMakeNewDraft: true };
    const NEW = 'iep.list.newDraft.open';
    async function openList(list: object[]) {
      const page = await openIep('/iep/students/s1');
      page.http.expectOne(LIST).flush(list);
      await page.render();
      return page;
    }

    it('makes a new Draft after a question that says what it is made from, and opens it', async () => {
      const page = await openList([cancelled, { ...cancelled, id: 'i0', canMakeNewDraft: false }]);
      expect(page.el.querySelectorAll('.card button')).toHaveLength(1);
      page.button(NEW)!.focus();
      await page.click(page.button(NEW));
      expect(page.asked[0].messageKey).toBe('iep.list.newDraft.message');
      const post = page.http.expectOne({ method: 'POST', url: LIST });
      expect(post.request.body).toBeNull();
      expectFocusWaitsOn(NEW);
      post.flush({ ...draft, id: 'i7' }, { status: 201, statusText: 'Created' });
      // The page of the IEP is loaded first, which takes longer on a busy computer.
      await arrivedAt(page, '/iep/ieps/i7');
    });

    it('makes none when the answer is no', async () => {
      const page = await openList([cancelled]);
      page.confirms.answer = false;
      await page.click(page.button(NEW));
      page.http.expectNone({ method: 'POST', url: LIST });
    });

    it('is not offered to who may not', async () => {
      const page = await openList([{ ...cancelled, canMakeNewDraft: false }]);
      expect(page.button(NEW)).toBeUndefined();
    });

    it.each(['draft_exists', 'student_left', 'no_eligible_diagnosis', 'diagnosis_in_use'])(
      'says why none was made, and reads the list again: %s',
      async (code) => {
        const page = await openList([cancelled]);
        await page.click(page.button(NEW));
        page.http.expectOne({ method: 'POST', url: LIST }).flush(
          {
            code: `iep.new_draft.${code}`,
            ...(code === 'draft_exists' && { draftIepId: 'i8' }),
          },
          { status: 409, statusText: 'Conflict' },
        );
        await page.render();
        page.http.expectOne(LIST).flush([{ ...cancelled, canMakeNewDraft: false }]);
        await page.render();
        const alert = page.el.querySelector('[role=alert]')!;
        expect(alert.textContent).toContain(`iep.errors.new_draft.${code}`);
        expect(alert.querySelector('a')?.getAttribute('href') ?? null).toBe(
          code === 'draft_exists' ? '/iep/ieps/i8' : null,
        );
        expect(page.button(NEW)).toBeUndefined();
      },
    );
  });

  it('is what the link on the student file opens', () => {
    expect(IEP_STUDENT_LINKS[0].route('s1')).toBe('/iep/students/s1');
  });
});
