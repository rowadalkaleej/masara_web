import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { MAINTAINER, READER, openCatalog } from '@modules/catalog/testing/open-catalog';
import root from '../../public/i18n/ar.json';
import ar from '../../public/i18n/catalog/ar.json';

const EVERYTHING = [...MAINTAINER, 'catalog.branch_services.view', 'audit.view'];

describe('the start page of the catalog', () => {
  async function open(permissions: string[], url = '/catalog') {
    const page = await openCatalog(
      url,
      [{ path: 'catalog', children: catalogRoutes }],
      permissions,
      { language: 'ar', translations: { ...root, catalog: ar } },
    );
    const { el } = page;
    return {
      ...page,
      /** Every group: its heading, and its links. */
      groups: () =>
        [...el.querySelectorAll('section')].map((section) => [
          section.querySelector('h2')!.textContent!.trim(),
          [...section.querySelectorAll('li a')].map((a) => a.getAttribute('href')),
        ]),
      names: () => [...el.querySelectorAll('li a .name')].map((a) => a.textContent!.trim()),
      link: (route: string) => el.querySelector(`li a[href="${route}"]`)!.textContent!,
    };
  }

  it('has every list and page of the catalog, in groups', async () => {
    const { groups } = await open(EVERYTHING);
    expect(groups()).toEqual([
      [
        'الطالب والتشخيص',
        [
          '/catalog/medical-categories',
          '/catalog/medical-diagnoses',
          '/catalog/disciplines',
          '/catalog/checklists',
          '/catalog/tools',
          '/catalog/assessment-types',
          '/catalog/age-ranges',
          '/catalog/support-levels',
        ],
      ],
      [
        'المهارات والأهداف',
        [
          '/catalog/domains',
          '/catalog/skill-areas',
          '/catalog/skill-items',
          '/catalog/goals',
          '/catalog/objectives',
          '/catalog/skill-categories',
          '/catalog/developmental-levels',
          '/catalog/skills',
        ],
      ],
      [
        'الخطة والجلسات',
        [
          '/catalog/iep-templates',
          '/catalog/plan-types',
          '/catalog/session-forms',
          '/catalog/services',
          '/catalog/branch-services',
          '/catalog/specializations',
          '/catalog/accommodations',
          '/catalog/teaching-strategies',
          '/catalog/assistive-tool-categories',
          '/catalog/assistive-tools',
        ],
      ],
      [
        'القياس',
        ['/catalog/rating-meanings', '/catalog/evaluation-scales', '/catalog/measurement-methods'],
      ],
      [
        'المراجعة والمتابعة',
        ['/catalog/standard-set', '/catalog/gaps', '/catalog/own-text', '/catalog/history'],
      ],
    ]);
  });

  it('leaves out what this person may not open', async () => {
    const { groups } = await open(READER);
    const routes = groups().flatMap(([, links]) => links);
    expect(routes).toHaveLength(30);
    for (const closed of ['own-text', 'branch-services', 'history']) {
      expect(routes).not.toContain(`/catalog/${closed}`);
    }
  });

  it('counts the entries of a list that are not reviewed yet', async () => {
    const { http, tick, link } = await open(READER);
    const requests = http.match((r) => r.params.get('review') === 'needed');
    const answer = (list: string, totalCount: number) =>
      requests
        .find((r) => r.request.url === `/api/v1/catalog/${list}`)!
        .flush({ items: [], page: 1, pageSize: 1, totalCount });
    answer('skill-items', 220);
    answer('goals', 0);
    await tick();
    // One answer does not wait for the others.
    expect(link('/catalog/skill-items')).toContain('220 غير مراجَع');
    expect(link('/catalog/goals').trim()).toBe('الأهداف العامة');
  });

  it('says how many entries a list has, also when that is none or its other number fails', async () => {
    const { http, tick, link } = await open(READER);
    const requests = http.match((r) => r.params.get('pageSize') === '1');
    const request = (list: string, review: string | null) =>
      requests.find(
        (r) =>
          r.request.url === `/api/v1/catalog/${list}` && r.request.params.get('review') === review,
      )!;
    const page = (totalCount: number) => ({ items: [], page: 1, pageSize: 1, totalCount });
    request('skill-items', null).flush(page(340));
    request('skill-items', 'needed').flush(page(220));
    request('goals', null).flush(page(12));
    request('goals', 'needed').flush(null, { status: 500, statusText: 'Error' });
    request('services', null).flush(page(0));
    request('tools', null).flush(null, { status: 500, statusText: 'Error' });
    await tick();
    expect(link('/catalog/skill-items')).toMatch(/340 عنصر\s*220 غير مراجَع/);
    expect(link('/catalog/goals')).toMatch(/12 عنصر\s*$/);
    expect(link('/catalog/services')).toContain('0 عنصر');
    expect(link('/catalog/tools')).not.toContain('عنصر');
  });

  it('finds a list by its name, also without the marks that people leave out', async () => {
    const { type, names, el } = await open(READER);
    type('catalog-search', 'الاهداف');
    expect(names()).toEqual(['الأهداف العامة', 'الأهداف التدريسية']);
    expect(el.querySelectorAll('section')).toHaveLength(1);
    expect(el.querySelector('[role=status]')!.textContent).toContain('2');

    type('catalog-search', 'فيزياء');
    expect(names()).toEqual([]);
    expect(el.textContent).toContain('لا توجد قائمة بهذا الاسم');

    type('catalog-search', '');
    expect(names()).toHaveLength(30);
  });

  it.each(['/catalog/goals', '/catalog/gaps', '/catalog/age-ranges', '/catalog/goals/new'])(
    'is one step above %s, which has no menu beside it',
    async (url) => {
      const { el } = await open(MAINTAINER, url);
      expect(el.querySelector('#module-nav')).toBeNull();
      const up = el.querySelector('app-page-header nav a')!;
      expect(up.getAttribute('href')).toBe('/catalog');
      expect(up.textContent!.trim()).toBe('دليل التربية الخاصة');
    },
  );
});
