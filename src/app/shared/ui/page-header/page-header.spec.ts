import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, LanguageService } from '@core';
import { PageAbove, PageHeader } from './page-header';

describe('PageHeader', () => {
  it('isolates the direction of the title and the subtitle', () => {
    TestBed.configureTestingModule({ imports: [TranslocoTestingModule.forRoot({})] });
    const fixture = TestBed.createComponent(PageHeader);
    fixture.componentRef.setInput('title', 'Can he come?');
    fixture.componentRef.setInput('subtitle', 'Layan (Lulu)');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1 > bdi')?.textContent).toBe('Can he come?');
    expect(el.querySelector('p > bdi')?.textContent).toBe('Layan (Lulu)');
    // The blocks themselves keep the direction of the page, and so its alignment.
    expect(el.querySelector('[dir]')).toBeNull();
    expect(el.querySelector('nav')).toBeNull();
  });

  function open(above: PageAbove[], permissions: string[] = [], inputs = {}): HTMLElement {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: { nav: { users: 'Users' }, layout: { pagesAbove: 'Pages above this one' } },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { hasPermissionAny: (p: string[]) => p.some((c) => permissions.includes(c)) },
        },
      ],
    });
    void TestBed.inject(LanguageService).use('en');
    const fixture = TestBed.createComponent(PageHeader);
    for (const [name, value] of Object.entries({ title: 'Edit', above, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('marks a name in the other language, in the title, below it and in a page above', () => {
    const el = open(
      [
        { labelKey: 'nav.users', link: '/a' },
        { label: 'سارة', link: '/b' },
      ],
      [],
      {
        title: 'منى سعد',
        subtitle: 'سارة العتيبي',
      },
    );
    const langs = [...el.querySelectorAll('bdi')].map((b) => [b.textContent, b.lang]);
    expect(langs).toEqual([
      ['Users', ''],
      ['سارة', 'ar'],
      ['منى سعد', 'ar'],
      ['سارة العتيبي', 'ar'],
    ]);
  });

  it('marks a name that stands in a sentence of the title', () => {
    const el = open([], [], { title: 'Welcome, \u2068منى\u2069' });
    const name = el.querySelector<HTMLElement>('h1 bdi bdi')!;
    expect([name.textContent, name.lang]).toEqual(['\u2068منى\u2069', 'ar']);
    expect(el.querySelector('h1')!.textContent.trim()).toBe('Welcome, \u2068منى\u2069');
  });

  const pages: PageAbove[] = [
    { labelKey: 'nav.users', link: '/identity/users', anyOf: ['users.view'] },
    { label: 'Sara (Riyadh)', link: ['/identity/users', 'u1'] },
  ];
  const links = (el: HTMLElement) =>
    [...el.querySelectorAll('nav li a')].map((a) => [
      a.textContent!.trim(),
      a.getAttribute('href'),
    ]);

  it('leads to the pages above this one, from the top down', () => {
    const el = open(pages, ['users.view']);
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('Pages above this one');
    expect(links(el)).toEqual([
      ['Users', '/identity/users'],
      ['Sara (Riyadh)', '/identity/users/u1'],
    ]);
    // A name keeps its own direction beside the others.
    expect(el.querySelector('nav bdi')).not.toBeNull();
  });

  it('leaves out a page that this person may not open', () => {
    expect(links(open(pages))).toEqual([['Sara (Riyadh)', '/identity/users/u1']]);
    TestBed.resetTestingModule();
    expect(open(pages.slice(0, 1)).querySelector('nav')).toBeNull();
  });
});
