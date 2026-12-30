import { catalogRoutes } from '../catalog.routes';
import { MAINTAINER, READER, openCatalog } from '../testing/open-catalog';

const translations = {
  catalog: {
    gaps: { title: 'Gaps in the catalog' },
    goals: { title: 'Goals' },
    services: { title: 'Services' },
    start: { none: 'Nothing has this name', found: 'Found: {{n}}' },
  },
};

describe('the first page of the catalog', () => {
  async function open(permissions = READER) {
    const { el, harness } = await openCatalog(
      '/catalog',
      [{ path: 'catalog', children: catalogRoutes }],
      permissions,
      { language: 'en', translations },
    );
    return {
      el,
      links: () => [...el.querySelectorAll('section a')].map((a) => a.getAttribute('href')),
      search: (text: string) => {
        const box = el.querySelector<HTMLInputElement>('#catalog-search')!;
        box.value = text;
        box.dispatchEvent(new Event('input'));
        harness.detectChanges();
      },
    };
  }

  it('links to the lists and to what is missing in them', async () => {
    const { links } = await open();
    expect(links()).toContain('/catalog/goals');
    expect(links()).toContain('/catalog/services');
    expect(links()).toContain('/catalog/gaps');
  });

  it('leaves out a page that this person may not open', async () => {
    expect((await open()).links()).not.toContain('/catalog/own-text');
  });

  it('has that page for who may open it', async () => {
    expect((await open(MAINTAINER)).links()).toContain('/catalog/own-text');
  });

  it('finds a list by its name, and says how many there are', async () => {
    const { el, links, search } = await open();
    search('gaps');
    expect(links()).toEqual(['/catalog/gaps']);
    expect(el.querySelector('[role=status]')!.textContent).toContain('Found: 1');
    expect(el.textContent).not.toContain('Nothing has this name');
    search('');
    expect(links()).toContain('/catalog/goals');
  });

  it('says that no list has such a name', async () => {
    const { el, links, search } = await open();
    search('zebra');
    expect(links()).toEqual([]);
    expect(el.textContent).toContain('Nothing has this name');
  });
});
