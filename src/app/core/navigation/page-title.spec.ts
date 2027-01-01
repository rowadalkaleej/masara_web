import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  TRANSLOCO_LOADER,
  Translation,
  TranslocoPipe,
  TranslocoService,
  provideTransloco,
} from '@jsverse/transloco';
import { Observable, Subject, of, throwError } from 'rxjs';
import { moduleTexts } from '../i18n/module-texts';
import { PageTitleStrategy } from './page-title';

@Component({
  selector: 'app-stub',
  imports: [TranslocoPipe],
  template: `{{ 'm.one' | transloco }}`,
})
class Stub {}

@Component({ selector: 'app-quiet', template: '' })
class Quiet {}

const TEXTS: Record<string, Translation> = {
  ar: { app: { name: 'مسارة' }, edit: 'تعديل' },
  en: { app: { name: 'Masara' }, edit: 'Edit' },
  'm/ar': { list: 'الطلاب', one: 'ملف الطالب' },
  'm/en': { list: 'Students', one: 'Student file' },
};

describe('PageTitleStrategy', () => {
  let late: Subject<Translation> | null;
  let isRefused: boolean;

  beforeEach(async () => {
    late = null;
    isRefused = false;
    TestBed.configureTestingModule({
      providers: [
        provideTransloco({
          config: { availableLangs: ['ar', 'en'], defaultLang: 'en', reRenderOnLangChange: true },
        }),
        {
          provide: TRANSLOCO_LOADER,
          useValue: {
            getTranslation: (path: string): Observable<Translation> => {
              if (isRefused && path.startsWith('m/')) return throwError(() => new Error('503'));
              return path === 'm/ar' && late ? late : of(TEXTS[path]);
            },
          },
        },
        provideRouter([
          {
            path: '',
            ...moduleTexts('m'),
            children: [
              { path: 'list', title: 'm.list', component: Stub },
              { path: 'edit', title: 'edit · m.one', component: Stub },
              { path: 'none', component: Stub },
              { path: 'quiet', title: 'm.list', component: Quiet },
            ],
          },
        ]),
        { provide: TitleStrategy, useExisting: PageTitleStrategy },
      ],
    });
    TestBed.inject(Title).setTitle('');
    TestBed.inject(TranslocoService).load('en').subscribe();
  });

  const open = async (url: string) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return harness;
  };
  const tab = () => TestBed.inject(Title).getTitle();

  /** As the language button does. */
  const useArabic = () => {
    const transloco = TestBed.inject(TranslocoService);
    transloco.setActiveLang('ar');
    transloco.load('ar').subscribe();
  };

  it('names the page first, then the app', async () => {
    await open('/list');
    expect(tab()).toBe('Students · Masara');
  });

  it('follows the page that opens', async () => {
    const harness = await open('/list');
    await harness.navigateByUrl('/edit');
    expect(tab()).toBe('Edit · Student file · Masara');
  });

  it('has the name of the app alone for a page without a title', async () => {
    const harness = await open('/list');
    await harness.navigateByUrl('/none');
    expect(tab()).toBe('Masara');
  });

  it('never shows a key, when the texts of the module cannot be loaded', async () => {
    isRefused = true;
    await open('/quiet');
    expect(tab()).toBe('Masara');
  });

  it('changes with the language', async () => {
    const harness = await open('/edit');
    useArabic();
    await harness.fixture.whenStable();
    expect(tab()).toBe('تعديل · ملف الطالب · مسارة');
  });

  it('keeps the title until the texts of the module are there in the other language', async () => {
    late = new Subject();
    const harness = await open('/list');
    useArabic();
    await harness.fixture.whenStable();
    expect(tab()).toBe('Students · Masara');

    late.next(TEXTS['m/ar']);
    late.complete();
    await harness.fixture.whenStable();
    expect(tab()).toBe('الطلاب · مسارة');
  });
});
