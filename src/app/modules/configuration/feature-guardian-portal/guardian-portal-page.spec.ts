import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, LanguageService, NotificationService, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { GuardianPortal } from '../data-access/models';
import { GuardianPortalPage } from './guardian-portal-page';

const URL = '/api/v1/configuration/guardian-portal';
const OPEN: GuardianPortal = {
  isClosed: false,
  noteAr: null,
  noteEn: null,
  changedAt: null,
  changedByName: null,
  changedByNameEn: null,
};
const CLOSED: GuardianPortal = {
  isClosed: true,
  noteAr: 'نعود يوم الأحد',
  noteEn: 'Back on Sunday',
  changedAt: '2026-12-28T10:00:00Z',
  changedByName: 'ليلى',
  changedByNameEn: 'Layla',
};

describe('GuardianPortalPage', () => {
  function setUp(state: GuardianPortal | null) {
    const confirm = { ask: vi.fn().mockResolvedValue(true) };
    const success = vi.fn();
    const warn = vi.fn();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: LanguageService, useValue: { code: () => 'en', dir: () => 'ltr' } },
        { provide: ConfirmService, useValue: confirm },
        { provide: NotificationService, useValue: { success, error: vi.fn(), warn } },
      ],
    });
    const fixture = TestBed.createComponent(GuardianPortalPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text);
    const type = (id: string, value: string) => {
      const field = el.querySelector<HTMLTextAreaElement>(id)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      field.dispatchEvent(new Event('blur'));
    };
    if (state) http.expectOne(URL).flush(state);
    fixture.detectChanges();
    return { http, confirm, success, warn, el, settle, button, type };
  }

  it('closes the portal with a note, after asking', async () => {
    const { http, confirm, success, el, settle, button, type } = setUp(OPEN);
    const state = el.querySelector('[role=status]')!;
    expect(state.textContent).toContain('configuration.guardianPortal.open');
    expect(el.textContent).toContain('configuration.guardianPortal.notePublic');
    expect(el.textContent).toContain('configuration.guardianPortal.noMessages');
    type('#noteAr', 'نعود يوم الأحد');
    button('configuration.guardianPortal.closeIt')!.click();
    await settle();

    expect(confirm.ask).toHaveBeenCalledOnce();
    const request = http.expectOne(`${URL}/close`);
    expect(request.request.body).toEqual({ noteAr: 'نعود يوم الأحد', noteEn: '' });
    request.flush(CLOSED);
    await settle();
    expect(success).toHaveBeenCalledExactlyOnceWith('configuration.guardianPortal.nowClosed');
    // The same element with another text, so a screen reader says it.
    expect(el.querySelector('[role=status]')).toBe(state);
    expect(state.textContent).toContain('configuration.guardianPortal.closed');
    expect(button('configuration.guardianPortal.openIt')).toBeDefined();
  });

  it('closes nothing when the answer is no', async () => {
    const { http, confirm, settle, button } = setUp(OPEN);
    confirm.ask.mockResolvedValue(false);
    button('configuration.guardianPortal.closeIt')!.click();
    await settle();
    http.expectNone(`${URL}/close`);
  });

  it('shows who closed it, and opens it again', async () => {
    const { http, el, settle, button } = setUp(CLOSED);
    expect(el.textContent).toContain('Layla');
    expect(el.querySelector<HTMLTextAreaElement>('#noteEn')!.value).toBe('Back on Sunday');

    button('configuration.guardianPortal.openIt')!.click();
    await settle();
    http.expectOne(`${URL}/open`).flush(OPEN);
    await settle();
    expect(button('configuration.guardianPortal.closeIt')).toBeDefined();
    expect(el.querySelector<HTMLTextAreaElement>('#noteEn')!.value).toBe('');
  });

  it('changes the note while it is closed, without asking', async () => {
    const { http, confirm, settle, button, type } = setUp(CLOSED);
    type('#noteEn', 'Back on Monday');
    button('configuration.guardianPortal.saveNote')!.click();
    await settle();
    expect(confirm.ask).not.toHaveBeenCalled();
    const request = http.expectOne({ method: 'PUT', url: `${URL}/note` });
    expect(request.request.body).toEqual({ noteAr: 'نعود يوم الأحد', noteEn: 'Back on Monday' });
    http.expectNone(`${URL}/close`);
  });

  it('shows that somebody opened it meanwhile, and closes nothing, when the note is saved', async () => {
    const { http, success, warn, el, settle, button, type } = setUp(CLOSED);
    type('#noteEn', 'Back on Monday');
    button('configuration.guardianPortal.saveNote')!.click();
    await settle();
    http
      .expectOne(`${URL}/note`)
      .flush(
        { code: 'configuration.guardian_portal.not_closed' },
        { status: 409, statusText: 'Conflict' },
      );
    http.expectOne(URL).flush(OPEN);
    await settle();
    expect(warn).toHaveBeenCalledExactlyOnceWith('configuration.guardianPortal.openedMeanwhile');
    expect(success).not.toHaveBeenCalled();
    expect(el.querySelector('[role=status]')!.textContent).toContain(
      'configuration.guardianPortal.open',
    );
    expect(button('configuration.guardianPortal.closeIt')).toBeDefined();
    expect(button('configuration.guardianPortal.saveNote')).toBeUndefined();
  });

  it('ties the hint and the warning to each note', () => {
    const { el } = setUp(OPEN);
    for (const id of ['noteAr', 'noteEn']) {
      const described = el.querySelector(`#${id}`)!.getAttribute('aria-describedby')!.split(' ');
      const texts = described.map((d) => el.querySelector(`#${d}`)?.textContent?.trim());
      expect(texts).toContain('configuration.guardianPortal.notePublic');
      expect(texts).toContain('configuration.guardianPortal.noteHint');
    }
  });

  it('sends no note that is too long', async () => {
    const { http, confirm, settle, button, type } = setUp(OPEN);
    type('#noteEn', 'a'.repeat(501));
    button('configuration.guardianPortal.closeIt')!.click();
    await settle();
    expect(confirm.ask).not.toHaveBeenCalled();
    http.expectNone(`${URL}/close`);
  });

  it('offers to try again when it could not be read', async () => {
    const { http, el, settle, button } = setUp(null);
    http.expectOne(URL).flush(null, { status: 503, statusText: 'x' });
    await settle();
    expect(button('configuration.guardianPortal.closeIt')).toBeUndefined();
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    http.expectOne(URL).flush(OPEN);
    await settle();
    expect(button('configuration.guardianPortal.closeIt')).toBeDefined();
  });

  it('keeps the focus on the button that opens the portal or closes it', async () => {
    const { http, settle, button } = setUp(CLOSED);
    button('configuration.guardianPortal.openIt')!.focus();
    button('configuration.guardianPortal.openIt')!.click();
    await settle();
    expectFocusWaitsOn('configuration.guardianPortal.openIt');
    http.expectOne(`${URL}/open`).flush(OPEN);
    await settle();
    expectFocusOn('configuration.guardianPortal.closeIt').click();
    await settle();
    expectFocusWaitsOn('configuration.guardianPortal.closeIt');
    http.expectOne(`${URL}/close`).flush(CLOSED);
    await settle();
    expectFocusOn('configuration.guardianPortal.openIt');
  });
});
