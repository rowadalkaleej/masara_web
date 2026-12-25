import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Translation, provideTransloco } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  EffectiveSettingsService,
  STUDENT_ACTIONS,
  StudentAction,
  provideHttp,
  provideTheme,
} from '@core';
import { Observable, Subject, of } from 'rxjs';
import { StudentFile } from './student-file';

@Component({ selector: 'app-refer-stub', template: '' })
class ReferStub {}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('an action of another module on the student file', () => {
  it('opens its dialog once the texts of that module are there', async () => {
    const texts = new Subject<Translation>();
    class Loader {
      getTranslation(path: string): Observable<Translation> {
        return path === 'other/en' ? texts : of({});
      }
    }
    const action: StudentAction = {
      key: 'refer',
      labelKey: 'studentActions.refer',
      icon: 'edit',
      anyOf: ['other.send'],
      statuses: ['Active'],
      scope: 'other',
      load: () => Promise.resolve(ReferStub),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        provideTransloco({
          config: { availableLangs: ['en'], defaultLang: 'en', prodMode: true },
          loader: Loader,
        }),
        { provide: APP_CONFIG, useValue: { apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: signal(null),
            hasPermission: () => false,
            hasPermissionAny: (codes: readonly string[]) => codes.includes('other.send'),
          },
        },
        {
          provide: EffectiveSettingsService,
          useValue: {
            timeZone: signal('Asia/Riyadh'),
            dateFormat: signal('dd/MM/yyyy'),
            calendar: signal('gregorian'),
          },
        },
        { provide: STUDENT_ACTIONS, multi: true, useValue: [action] },
      ],
    });
    const fixture = TestBed.createComponent(StudentFile);
    fixture.componentRef.setInput('id', 's1');
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .match((r) => r.url.endsWith('/students/s1'))
      .forEach((r) =>
        r.flush({
          id: 's1',
          studentNumber: 'RA-1',
          fullNameAr: 'طالب',
          fullNameEn: null,
          status: 'Active',
          gender: 'Male',
          idType: 'NationalId',
          idNumber: '1000000000',
          dateOfBirth: '2018-01-01',
        }),
      );
    await settle();
    fixture.detectChanges();
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLElement) =>
      b.textContent!.includes('studentActions.refer'),
    ) as HTMLButtonElement;
    button.click();
    await settle();
    expect(document.querySelector('app-refer-stub')).toBeNull();

    texts.next({});
    texts.complete();
    await settle();
    expect(document.querySelector('app-refer-stub')).not.toBeNull();
  });
});
