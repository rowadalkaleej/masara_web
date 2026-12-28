import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { homeRoutes } from '@modules/home/home.routes';
import { ACCOMMODATION_TYPES } from '@modules/iep/data-access/accommodation-models';
import { ClassAccommodations } from '@modules/iep/data-access/class-view-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { noDay } from '@modules/iep/testing/session-data';
import { entry } from '@modules/iep/testing/iep-data';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, home: arHome, iep: arIep },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, home: enHome, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|home|common|errors)\.\w|[{}]|undefined|null/;
const MINE = '/api/v1/iep/accommodations/mine';

const reem: ClassAccommodations = {
  student: { id: 's1', fullNameAr: 'ريم', fullNameEn: 'Reem' },
  accommodations: ACCOMMODATION_TYPES.map((type, i) => ({
    accommodation: entry(type, `تسهيل ${i}`, `Accommodation ${i}`),
    type,
    forAllSubjects: i > 0,
    subjects: i > 0 ? [] : [entry('ma', 'رياضيات', 'Math'), entry('sc', 'علوم', 'Science')],
    note: i > 0 ? null : 'Near the board',
    mark: i === 0 ? 'New' : i === 1 ? 'Changed' : null,
  })),
  lastNewsAt: '2026-03-12T08:00:00Z',
};

const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the accommodations in class, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(url: string, { language, translations }: Language) {
    TestBed.overrideProvider(AuthService, {
      useValue: {
        accessToken: () => null,
        isAuthenticated: () => false,
        user: () => ({ fullName: 'نورة', fullNameEn: 'Noura' }),
        portal: () => 'staff',
        permissions: () => new Set(),
        hasPermission: () => false,
        hasPermissionAny: () => false,
      },
    });
    TestBed.overrideProvider(MatIconRegistry, { useValue: new FakeMatIconRegistry() });
    TestBed.overrideProvider(BranchContextService, {
      useValue: {
        branches: () => [],
        activeBranchId: () => null,
        activeBranch: () => null,
        holdsRole: (keys: readonly string[]) => keys.includes('teacher'),
      },
    });
    const opened = await openCatalog(
      url,
      [
        { path: 'home', children: homeRoutes },
        { path: 'iep', children: iepRoutes },
      ],
      [],
      { language, translations },
    );
    const tick = async () => {
      for (let i = 0; i < 3; i++) await opened.tick();
    };
    await tick();
    return { ...opened, tick };
  }

  describe('on the home page', () => {
    /** The line, on a page of which every other part is empty. */
    async function line(mine: { mark: 'New' | 'Changed' | null }[], given: Language) {
      const page = await open('/home', given);
      // The Today list comes with code of its own.
      (await page.requestTo('/api/v1/iep/sessions/mine/today')).flush(noDay);
      for (const request of page.http.match(() => true)) {
        // The page only counts: that is not looking.
        expect(request.request.method).toBe('GET');
        const { url } = request.request;
        if (url === MINE) request.flush(mine.map((a) => ({ accommodations: [a] })));
        else if (/\/(care-team\/my-students|needing-action)$/.test(url))
          request.flush({ items: [], totalCount: 0 });
        else if (url.endsWith('/attention-list/mine'))
          request.flush({ waitsForDecision: [], worthALook: [] });
        else request.flush(url.endsWith('/home') ? null : []);
      }
      await page.tick();
      page.http.verify();
      expect(document.documentElement.dir).toBe(given.dir);
      return page.el.querySelector('app-class-accommodations-line');
    }

    it.each([
      { ...arabic, n: 1, says: 'طالب واحد في مجموعاتك له تسهيلات' },
      { ...arabic, n: 2, says: 'طالبان في مجموعاتك لهما تسهيلات' },
      { ...arabic, n: 3, says: '3 طلاب في مجموعاتك لهم تسهيلات' },
      { ...arabic, n: 11, says: '11 طالبًا في مجموعاتك لهم تسهيلات' },
      { ...arabic, n: 100, says: '100 طالب في مجموعاتك لهم تسهيلات' },
      { ...english, n: 1, says: '1 student in your groups has accommodations' },
      { ...english, n: 3, says: '3 students in your groups have accommodations' },
    ])('counts $n students and opens the list ($language)', async ({ n, says, ...given }) => {
      const el = (await line(Array(n).fill({ mark: null }), given))!;
      expect(words(el)).toBe(says);
      expect(el.querySelector('a')!.getAttribute('href')).toBe('/iep/accommodations');
    });

    it.each([
      { ...arabic, says: 'جديد أو متغيّر' },
      { ...english, says: 'New or changed' },
    ])('says that something is new ($language)', async ({ says, ...given }) => {
      const el = (await line([{ mark: 'Changed' }, { mark: null }], given))!;
      expect(words(el)).toContain(says);
    });

    it('has no line, and no task, when there are none', async () => {
      expect(await line([], english)).toBeNull();
    });
  });

  it.each([
    { ...arabic, texts: ['جديد', 'تغيّر', 'كل المواد', 'رياضيات وعلوم', 'الاختبارات'] },
    { ...english, texts: ['New', 'Changed', 'All subjects', 'Math and Science', 'Tests'] },
  ])('have every text on the list ($language)', async ({ texts, ...given }) => {
    const page = await open('/iep/accommodations', given);
    page.http.expectOne(MINE).flush([reem]);
    await page.tick();
    for (const text of texts) expect(words(page.el)).toContain(text);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, word: /خطة|خطط/ },
    { ...english, word: /IEP|plan/i },
  ])('speak of no IEP when there is nothing to see ($language)', async ({ word, ...given }) => {
    const url = '/api/v1/iep/students/s1/accommodations';
    let page = await open('/iep/students/s1/accommodations', given);
    page.http.expectOne(url).flush({ ...reem, accommodations: [], lastNewsAt: null });
    await page.tick();
    expect(page.el.textContent).not.toMatch(RAW);
    expect(page.el.textContent).not.toMatch(word);

    TestBed.resetTestingModule();
    page = await open('/iep/students/s1/accommodations', given);
    page.http
      .expectOne(url)
      .flush({ code: 'iep.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await page.tick();
    expect(page.el.querySelector('[role=alert]')).not.toBeNull();
    expect(page.el.textContent).not.toMatch(RAW);
    expect(page.el.textContent).not.toMatch(word);
  });
});
