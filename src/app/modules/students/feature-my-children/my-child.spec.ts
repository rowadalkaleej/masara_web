import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, MY_CHILD_CARDS, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { MyChildDetails } from '../data-access/models';
import { myChildrenRoutes } from '../students.routes';

@Component({ selector: 'app-other-page', template: 'another page' })
class OtherPage {}

/** A card that says nothing about unsaved input. */
@Component({ selector: 'app-plain-card', template: 'plain card' })
class PlainCard {
  readonly studentId = input.required<string>();
}

@Component({
  selector: 'app-form-card',
  template: '<input #text /><button type="button" (click)="text.value = \'\'">save</button>',
})
class FormCard {
  readonly studentId = input.required<string>();
  hasUnsavedChanges = () =>
    document.querySelector<HTMLInputElement>('app-form-card input')!.value !== '';
}

const child = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'ليان',
    fullNameEn: null,
    nameAr: { first: 'ليان', father: null, grandfather: null, family: null },
    nameEn: null,
    hasPhoto: false,
    dateOfBirth: '2018-01-01',
    gender: 'Female',
    idNumber: '1',
    primaryLanguage: null,
    address: null,
  },
  guardians: [],
  siblings: [],
  enrolments: [],
  family: null,
} as unknown as MyChildDetails;

describe("a child's page in the parent area", () => {
  /** Opens the page with a card of another module that has a form, and answers the question with `leave`. */
  async function open(leave: boolean, answer: (r: TestRequest) => unknown = (r) => r.flush(child)) {
    const ask = vi.fn(() => Promise.resolve(leave));
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            { path: 'my-children', children: myChildrenRoutes },
            { path: 'other', component: OtherPage },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            permissions: () => new Set(),
            user: () => ({ id: 'u9', mustChangePassword: false }),
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
        { provide: ConfirmService, useValue: { ask } },
        {
          provide: MY_CHILD_CARDS,
          multi: true,
          useValue: [
            { scope: 'other', load: () => Promise.resolve(PlainCard) },
            { scope: 'other', load: () => Promise.resolve(FormCard) },
          ],
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create('/my-children/s1');
    const settle = async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
    };
    await settle();
    answer(http.expectOne('/api/v1/students/my-children/s1'));
    await settle();
    await settle();
    const el = harness.fixture.nativeElement as HTMLElement;
    return {
      ask,
      router,
      el,
      http,
      settle,
      type: (text: string) => {
        el.querySelector<HTMLInputElement>('app-form-card input')!.value = text;
      },
    };
  }

  it('has the name of the child as its title', async () => {
    const { el } = await open(false);
    expect(el.querySelector('h1')!.textContent.trim()).toBe('ليان');
  });

  it('has a title and a way back when the child cannot be found', async () => {
    const { el } = await open(false, (r) =>
      r.flush(null, { status: 404, statusText: 'Not Found' }),
    );
    expect(el.querySelector('h1')!.textContent.trim()).toBe('students.myChildren.title');
    expect(el.textContent).toContain('students.myChildren.notFound');
    expect(el.querySelector('a[href="/my-children"]')).not.toBeNull();
  });

  it('says that the child could not be read, never that there is none, and tries again', async () => {
    const { el, http, settle } = await open(false, (r) =>
      r.flush(null, { status: 503, statusText: 'Service Unavailable' }),
    );
    expect(el.querySelector('h1')!.textContent.trim()).toBe('students.myChildren.title');
    expect(el.textContent).not.toContain('students.myChildren.notFound');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    http.expectOne('/api/v1/students/my-children/s1').flush(child);
    await settle();
    expect(el.querySelector('h1')!.textContent.trim()).toBe('ليان');
    expect(el.querySelector('app-load-failed')).toBeNull();
  });

  it('shows that it loads until the first answer, also while it is tried again', async () => {
    const pending: TestRequest[] = [];
    const { el, http, settle } = await open(false, (r) => pending.push(r));
    expect(el.querySelector('h1')!.textContent.trim()).toBe('students.myChildren.title');
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.querySelector('mat-tab-group')).toBeNull();
    pending[0].flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    http.expectOne('/api/v1/students/my-children/s1').flush(child);
    await settle();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')!.textContent.trim()).toBe('ليان');
    expect(el.querySelector('app-skeleton')).toBeNull();
  });

  it('says that the grades could not be read, never that there are none, and tries again', async () => {
    const { el, http, settle } = await open(false);
    [...el.querySelectorAll<HTMLElement>('[role=tab]')]
      .find((tab) => tab.textContent!.includes('students.tabs.grades'))!
      .click();
    await settle();
    const grades = () => el.querySelector('.grades')!;
    expect(grades().querySelector('app-skeleton')).not.toBeNull();
    expect(grades().textContent).not.toContain('students.results.none');
    const url = '/api/v1/students/my-children/s1/results';
    http.expectOne(url).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(grades().textContent).not.toContain('students.results.none');
    grades().querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    http.expectOne(url).flush([]);
    await settle();
    expect(grades().textContent).toContain('students.results.none');
  });

  it('is left at once while no card holds unsaved input', async () => {
    const { ask, router, el } = await open(false);
    expect(el.textContent).toContain('plain card');
    await router.navigateByUrl('/other');
    expect(ask).not.toHaveBeenCalled();
    expect(router.url).toBe('/other');
  });

  it('asks before a link in the app loses the unsaved input of a card, and does what is answered', async () => {
    const staying = await open(false);
    staying.type('typed');
    await staying.router.navigateByUrl('/other');
    expect(staying.ask).toHaveBeenCalledTimes(1);
    expect(staying.router.url).toBe('/my-children/s1');

    TestBed.resetTestingModule();
    const leaving = await open(true);
    leaving.type('typed');
    await leaving.router.navigateByUrl('/other');
    expect(leaving.ask).toHaveBeenCalledTimes(1);
    expect(leaving.router.url).toBe('/other');
  });
});
