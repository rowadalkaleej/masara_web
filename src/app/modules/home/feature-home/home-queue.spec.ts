import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HomeQueue } from './home-queue';

describe('HomeQueue', () => {
  it.each([
    ['ar', 'بحث'],
    ['en', 'Search'],
  ])('names the button of the student search (%s)', async (language, name) => {
    TestBed.configureTestingModule({
      imports: [
        HomeQueue,
        TranslocoTestingModule.forRoot({
          langs: { ar: { common: { search: 'بحث' } }, en: { common: { search: 'Search' } } },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: language },
          preloadLangs: true,
        }),
      ],
      providers: [provideRouter([]), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
    });
    const fixture = TestBed.createComponent(HomeQueue);
    fixture.componentRef.setInput('data', {
      students: null,
      education: null,
      overview: null,
      children: [],
      myStudents: [],
    });
    fixture.componentRef.setInput('tasks', []);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('.search button')!;
    expect(button.getAttribute('aria-label')).toBe(name);
  });
});
