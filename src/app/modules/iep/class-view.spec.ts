import { IepAccommodation } from './data-access/accommodation-models';
import { ClassAccommodations } from './data-access/class-view-models';
import { entry, longerTime, suggestedAccommodation } from './testing/iep-data';
import { API, openIep } from './testing/open-iep';

const ONE = `${API}/students/s1/accommodations`;
const MINE = `${API}/accommodations/mine`;
const SEEN = `${MINE}/seen`;

const inClass = ({ accommodation, type, forAllSubjects, subjects, note }: IepAccommodation) => ({
  accommodation,
  type,
  forAllSubjects,
  subjects,
  note,
});
const reem: ClassAccommodations = {
  student: { id: 's1', fullNameAr: 'ريم', fullNameEn: 'Reem' },
  accommodations: [
    { ...inClass(suggestedAccommodation), mark: 'Changed' },
    { ...inClass(longerTime), mark: 'New' },
    {
      ...inClass(longerTime),
      accommodation: entry('hw', 'واجب أقصر', 'Shorter homework'),
      mark: null,
    },
  ],
  lastNewsAt: '2026-03-12T08:00:00.123456+00:00',
};
const omar: ClassAccommodations = {
  student: { id: 's2', fullNameAr: 'عمر', fullNameEn: null },
  accommodations: [{ ...inClass(longerTime), mark: null }],
  lastNewsAt: '2026-03-01T08:00:00+00:00',
};

const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

describe('the accommodations of one student, for a teacher of the group', () => {
  async function open(answer: ClassAccommodations) {
    const page = await openIep('/iep/students/s1/accommodations');
    page.http.expectOne(ONE).flush(answer);
    await page.render();
    return page;
  }

  it('are grey lines until they are read', async () => {
    const page = await openIep('/iep/students/s1/accommodations');
    expect(page.el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
  });

  it('have the student, and each accommodation with its type, subjects, note and mark', async () => {
    const page = await open(reem);
    expect(words(page.el.querySelector('h2')!)).toBe('Reem');
    const items = [...page.el.querySelectorAll('.accommodation')];
    expect(items.map((i) => words(i.querySelector('h3')!))).toEqual([
      'Front seat iep.classView.marks.Changed',
      'Longer time iep.classView.marks.New',
      'Shorter homework',
    ]);
    expect(items[0].textContent).toContain('iep.accommodations.types.ClassroomEnvironment');
    expect(items[0].textContent).toContain('Math');
    expect([...items[0].querySelectorAll('dd bdi')].map((b) => b.textContent)).toContain(
      'Near the board',
    );
    expect(items[1].textContent).toContain('iep.accommodations.allSubjects');
    expect(items[1].textContent).not.toContain('iep.accommodations.note');
  });

  it('lead nowhere into the IEP', async () => {
    const page = await open(reem);
    expect(page.el.querySelectorAll('a')).toHaveLength(0);
  });

  it('are reported as seen once, up to the last news that was shown, and the marks stay', async () => {
    const page = await open(reem);
    const seen = page.http.expectOne(SEEN);
    expect(seen.request.method).toBe('POST');
    expect(seen.request.body).toEqual({
      seen: [{ studentId: 's1', lastNewsAt: reem.lastNewsAt }],
    });
    seen.flush(null, { status: 204, statusText: 'No Content' });
    await page.render();
    page.http.verify();
    expect(page.el.textContent).toContain('iep.classView.marks.New');
  });

  it('stay as they are when that report fails, without a message', async () => {
    const page = await open(reem);
    page.http.expectOne(SEEN).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    expect(page.el.querySelectorAll('.accommodation')).toHaveLength(3);
    expect(document.body.textContent).not.toContain('errors.unavailable');
    page.http.verify();
  });

  it('say that there are none without a reason, and report nothing', async () => {
    const page = await open({ ...reem, accommodations: [], lastNewsAt: null });
    const card = page.el.querySelector('.card')!;
    expect([...card.children].map(words)).toEqual(['Reem', 'iep.classView.empty']);
    page.http.verify();
  });

  it('are not found for who does not teach the group, without a word about an IEP', async () => {
    const page = await openIep('/iep/students/s1/accommodations');
    page.http
      .expectOne(ONE)
      .flush({ code: 'iep.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.render();
    expect(words(page.el.querySelector('[role=alert]')!)).toBe('iep.classView.notFound');
    expect(page.button('common.retry')).toBeUndefined();
    page.http.verify();
  });

  it('can be tried again when they could not be loaded', async () => {
    const page = await openIep('/iep/students/s1/accommodations');
    page.http.expectOne(ONE).flush(null, { status: 503, statusText: 'Unavailable' });
    await page.render();
    await page.click(page.button('common.retry'));
    // Nothing was seen yet.
    page.http.expectNone(SEEN);
    page.http.expectOne(ONE).flush(reem);
    await page.render();
    expect(page.el.querySelectorAll('.accommodation')).toHaveLength(3);
    page.http.expectOne(SEEN);
  });
});

describe('the accommodations in all groups of a teacher', () => {
  it('have a card for each student in the order of the API, and are reported as seen together', async () => {
    const page = await openIep('/iep/accommodations');
    page.http.expectOne(MINE).flush([reem, omar]);
    await page.render();
    const cards = [...page.el.querySelectorAll('.card')];
    expect(cards.map((c) => words(c.querySelector('h2')!))).toEqual(['Reem', 'عمر']);
    expect(cards.map((c) => c.querySelectorAll('.accommodation').length)).toEqual([3, 1]);
    expect(cards[1].textContent).not.toContain('iep.classView.marks');
    expect(page.http.expectOne(SEEN).request.body).toEqual({
      seen: [
        { studentId: 's1', lastNewsAt: reem.lastNewsAt },
        { studentId: 's2', lastNewsAt: omar.lastNewsAt },
      ],
    });
  });

  it('say so when there are none', async () => {
    const page = await openIep('/iep/accommodations');
    page.http.expectOne(MINE).flush([]);
    await page.render();
    expect(page.el.textContent).toContain('iep.classView.empty');
    page.http.verify();
  });
});
