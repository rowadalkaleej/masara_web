import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService } from '@core';
import { PageAbove, PageHeader } from './page-header';

describe('PageHeader', () => {
  it('isolates the direction of the title and the subtitle', () => {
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

  function open(above: PageAbove[], permissions: string[] = []): HTMLElement {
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
    const fixture = TestBed.createComponent(PageHeader);
    fixture.componentRef.setInput('title', 'Edit');
    fixture.componentRef.setInput('above', above);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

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
