import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { APP_CONFIG, AuthService, NotificationService, provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusWaitsOn } from '@shared/testing';
import { openReportRequest } from './open-report-request';

const REQUESTS = '/api/v1/conversations/report-requests';

describe('a guardian who asks for a progress report', () => {
  /** As the page of another module opens it. */
  async function open() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, 'conversations/en': {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            user: () => null,
            leaveGuardianPortal: async () => undefined,
          },
        },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const success = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        TestBed.tick();
      }
    };
    await openReportRequest(TestBed.inject(Injector), 's1');
    await settle();
    const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
    return {
      http: TestBed.inject(HttpTestingController),
      navigate,
      success,
      settle,
      dialog,
      type: (text: string) => {
        const note = dialog()!.querySelector('textarea')!;
        note.value = text;
        note.dispatchEvent(new Event('input'));
      },
      send: async () => {
        dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
        await settle();
      },
    };
  }

  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['without a note', '   ', { studentId: 's1' }],
    [
      'with a note',
      ' Before the holiday, please ',
      { studentId: 's1', note: 'Before the holiday, please' },
    ],
  ])('sends it %s, and comes to the conversation', async (_, typed, body) => {
    const page = await open();
    page.type(typed);
    await page.send();
    const sent = page.http.expectOne(REQUESTS);
    expect(sent.request.body).toEqual(body);
    sent.flush({ id: 'c7' });
    await page.settle();
    expect(page.navigate).toHaveBeenCalledExactlyOnceWith(['/conversations', 'c7']);
    expect(page.success).toHaveBeenCalledWith('conversations.reportRequest.ask.sent');
  });

  it('reads why it was refused, and keeps the note', async () => {
    const page = await open();
    page.type('Please');
    await page.send();
    page.http
      .expectOne(REQUESTS)
      .flush(
        { code: 'conversations.questions.branch_inactive' },
        { status: 409, statusText: 'Conflict' },
      );
    await page.settle();
    expect(page.dialog()!.querySelector('[role=alert]')!.textContent).toContain(
      'conversations.errors.questions.branch_inactive',
    );
    expect(page.dialog()!.querySelector('textarea')!.value).toBe('Please');
    expect(page.navigate).not.toHaveBeenCalled();
  });

  it('is sent once while it waits, and keeps the focus on the button after a failure', async () => {
    const page = await open();
    const [cancel, send] = page
      .dialog()!
      .querySelectorAll<HTMLButtonElement>('mat-dialog-actions button');
    send.focus();
    send.click();
    await page.settle();
    expectFocusWaitsOn('conversations.reportRequest.ask.send');
    send.click();
    cancel.click();
    await page.settle();
    expect(page.dialog()).not.toBeNull();
    page.http.expectOne(REQUESTS).flush({}, { status: 503, statusText: 'Unavailable' });
    await page.settle();
    expect(document.activeElement).toBe(send);
    send.click();
    page.http.expectOne(REQUESTS);
  });

  it('is gone when the Guardian portal closed meanwhile, which has a page of its own', async () => {
    const page = await open();
    page.type('Please');
    await page.send();
    page.http
      .expectOne(REQUESTS)
      .flush({ code: 'identity.guardian_portal.closed' }, { status: 403, statusText: 'Forbidden' });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(page.dialog()).toBeNull();
    });
    expect(page.navigate).not.toHaveBeenCalled();
  });

  it('does not send a note that is too long', async () => {
    const page = await open();
    page.type('x'.repeat(4001));
    await page.send();
    page.http.expectNone(REQUESTS);
    expect(page.dialog()!.textContent).toContain('validation.');
  });
});
