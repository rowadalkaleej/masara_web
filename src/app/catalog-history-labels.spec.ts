import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { READER, detailsOf, openCatalog, summary } from '@modules/catalog/testing/open-catalog';
import { masteryRuleText } from '@modules/catalog/ui/objective-defaults';
import arRoot from '../../public/i18n/ar.json';
import arCatalog from '../../public/i18n/catalog/ar.json';
import enCatalog from '../../public/i18n/catalog/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, catalog: arCatalog } };
const english = { language: 'en' as const, translations: { ...enRoot, catalog: enCatalog } };
/** A key without a translation, a mark without its value, a missing value, and a raw name of the API. */
const RAW =
  /(catalog|definitions|common|status|audit)\.\w|[{}]|undefined|skillItem|ChecklistId|ChecklistVersion|Content/;
const API = '/api/v1/catalog';

const item = (skillItem: string, en: 'Listening' | 'Speaking') => ({
  section: { ar: en === 'Listening' ? 'الاستماع' : 'التحدث', en },
  skillItem,
  objective: null,
});
const change = (id: string, extra: object) => ({
  id,
  timestamp: '2026-12-25T10:00:00Z',
  action: 'Update',
  entityName: 'ChecklistVersion',
  module: 'catalog',
  userId: 'u1',
  userEmail: 'omar@example.test',
  oldValues: null,
  newValues: null,
  changedColumns: [],
  ...extra,
});
const ROWS = [
  change('r1', {
    action: 'Create',
    entityId: 'c1,3',
    newValues: {
      ChecklistId: 'c1',
      Number: 3,
      Items: JSON.stringify(
        ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7'].map((i) => item(i, 'Listening')),
      ),
      Content: null,
      UsedAt: null,
      CreatedAt: '2026-12-25T10:00:00Z',
      CreatedBy: 'u1',
      Version: 1,
    },
  }),
  change('r2', {
    entityId: 'c1,2',
    oldValues: {
      Items: JSON.stringify([
        item('i1', 'Listening'),
        item('i2', 'Listening'),
        item('i3', 'Speaking'),
      ]),
    },
    newValues: {
      Items: JSON.stringify([
        item('i1', 'Listening'),
        item('i3', 'Speaking'),
        item('i2', 'Speaking'),
        item('i4', 'Speaking'),
      ]),
    },
    changedColumns: ['Items'],
  }),
  change('r3', {
    entityId: 'c1,1',
    oldValues: { Content: null },
    newValues: { Content: '{"nameAr":"قديم"}' },
    changedColumns: ['Content'],
  }),
  change('r4', {
    action: 'Delete',
    entityId: 'c1,1',
    oldValues: {
      ChecklistId: 'c1',
      Number: 1,
      Items: JSON.stringify([item('i1', 'Listening'), item('i2', 'Listening')]),
      Content: null,
      UsedAt: null,
      CreatedAt: '2026-12-25T10:00:00Z',
      CreatedBy: 'u1',
      Version: 1,
    },
  }),
];
const PAGE = { items: ROWS, page: 1, pageSize: 10, totalCount: ROWS.length };
const ITEMS = ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7'].map((id) => summary(id, 'skill_item'));

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe.each([
  {
    ...arabic,
    made: ['الإصدار: 3', 'البنود: i1 ar وi2 ar وi3 ar وi4 ar وi5 ar و2 غيرها'],
    edited: ['بنود أُضيفت: i4 ar', 'بنود نُقلت إلى القسم «التحدث»: i2 ar'],
    deleted: ['الإصدار: 1', 'بنود أُزيلت: i1 ar وi2 ar'],
    deletion: 'حذف إصدار من بنود القائمة',
  },
  {
    ...english,
    made: ['Version: 3', 'Items: i1 en, i2 en, i3 en, i4 en, i5 en, and 2 more'],
    edited: ['Items added: i4 en', 'Items moved to the section "Speaking": i2 en'],
    deleted: ['Version: 1', 'Items removed: i1 en and i2 en'],
    deletion: "Version of the checklist's items deleted",
  },
])('the history of the items of a checklist ($language)', ({ language, translations, ...told }) => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  const open = (url: string) =>
    openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], [...READER, 'audit.view'], {
      language,
      translations,
    });
  type Page = Awaited<ReturnType<typeof open>>;
  const lines = (page: Page) =>
    [...page.el.querySelectorAll('app-audit-table tbody tr')].map((row) =>
      [...row.querySelectorAll('.changes li')].map((li) =>
        [...li.querySelectorAll('strong, .muted > app-sentence')]
          .map((p) => p.textContent!.trim())
          .join(': '),
      ),
    );

  const lastRow = (page: Page) =>
    [...page.el.querySelectorAll('app-audit-table tbody tr')].at(-1)!.textContent!;

  it('tells it in words in the history of the module, with a link to the checklist', async () => {
    const page = await open('/catalog/history');
    await page.tick();
    page.http.expectOne((r) => r.url === '/api/v1/audit').flush(PAGE);
    page.http
      .expectOne((r) => r.url === `${API}/definitions/lookup` && r.params.get('ids') === 'c1')
      .flush([summary('c1', 'checklist')]);
    page.http.expectOne((r) => r.url === `${API}/definitions/lookup`).flush(ITEMS);
    await page.tick();
    expect(lines(page)).toEqual([told.made, told.edited, [], told.deleted]);
    expect(lastRow(page)).toContain(told.deletion);
    const links = [...page.el.querySelectorAll('app-audit-table tbody a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      Array(4).fill('/catalog/checklists/c1'),
    );
    expect(page.el.querySelector('app-audit-table')!.textContent).not.toMatch(RAW);
  });

  it('tells it in words in the history of the checklist', async () => {
    const page = await open('/catalog/checklists/c1');
    page.http.expectOne(`${API}/checklists/c1`).flush({
      ...detailsOf('c1', 'checklist', { attributes: { discipline: 'slt', masteryRule: null } }),
      currentVersion: 3,
      currentVersionIsUsed: false,
      sections: [],
    });
    page.http.expectOne(`${API}/checklists/c1/usage`).flush([]);
    await page.tick();
    await page.tick();
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!.click();
    await page.tick();
    await page.tick();
    page.http
      .expectOne((r) => r.url === '/api/v1/audit' && r.params.get('entityId') === 'c1')
      .flush(PAGE);
    page.http.expectOne((r) => r.url === `${API}/skill-items/lookup`).flush(ITEMS);
    await page.tick();
    expect(lines(page)).toEqual([told.made, told.edited, [], told.deleted]);
    expect(lastRow(page)).toContain(told.deletion);
    expect(page.el.querySelector('app-audit-table')!.textContent).not.toMatch(RAW);
  });
});

describe('a mastery rule', () => {
  const translate =
    (texts: object) =>
    (key: string, params: Record<string, unknown> = {}): string => {
      const text = key
        .split('.')
        .slice(1)
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], texts) as string;
      return text.replace(/\{\{(\w+)\}\}/g, (_, name) => String(params[name]));
    };

  it.each([
    ['ar', arCatalog, { sessions: 3, consecutive: true }, '3 جلسات (متتالية)'],
    ['ar', arCatalog, { sessions: 2, consecutive: false }, 'جلستان (متتالية أو غير متتالية)'],
    [
      'ar',
      arCatalog,
      { percent: 80, sessions: 3, consecutive: true },
      '80% خلال 3 جلسات (متتالية)',
    ],
    ['en', enCatalog, { sessions: 1, consecutive: true }, '1 session in a row'],
    ['en', enCatalog, { sessions: 4, consecutive: false }, '4 sessions in a row or not'],
    [
      'en',
      enCatalog,
      { percent: 85, sessions: 3, consecutive: true },
      '85% in 3 sessions in a row',
    ],
  ])('reads as one sentence (%s)', (language, texts, rule, expected) => {
    expect(masteryRuleText(rule, translate(texts), language)).toBe(expected);
  });
});
