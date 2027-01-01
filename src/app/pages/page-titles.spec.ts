import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Forbidden } from './forbidden/forbidden';
import { NoBranch } from './no-branch/no-branch';
import { Unavailable } from './unavailable/unavailable';

it.each([
  { page: Forbidden, title: 'forbidden.title', message: 'forbidden.message' },
  { page: NoBranch, title: 'noBranch.title', message: 'noBranch.message' },
  { page: Unavailable, title: 'unavailable.title', message: 'errors.unavailable' },
])('a page that opens in place of another one has a title: $title', ({ page, title, message }) => {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [provideRouter([]), { provide: AuthService, useValue: {} }],
  });
  const fixture = TestBed.createComponent<unknown>(page);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  expect([...el.querySelectorAll('h1')].map((h) => h.textContent.trim())).toEqual([title]);
  // Once each.
  for (const text of [title, message]) expect(el.textContent.split(text)).toHaveLength(2);
});
