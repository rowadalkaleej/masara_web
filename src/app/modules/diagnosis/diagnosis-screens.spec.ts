import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, StudentActionTarget, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { EducationalDiagnosis, Referral } from './data-access/models';
import { diagnosisRoutes } from './diagnosis.routes';
import { ReferDialog } from './feature-referrals/refer-dialog';

@Component({ template: 'forbidden' })
class Forbidden {}

const API = '/api/v1/diagnosis';
const SCOPE = '/api/v1/identity/me/special-education-scope';
const SEND = 'diagnosis.referrals.send';
const branch = (id: string) => ({ id, code: id, nameAr: id, nameEn: id, isActive: true });
const NOBODY = { isHeadSupervisor: false, supervisorBranches: [] };
const SUPERVISOR = { isHeadSupervisor: false, supervisorBranches: [branch('b1')] };
const TWO_BRANCHES = { isHeadSupervisor: false, supervisorBranches: [branch('b1'), branch('b2')] };

const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
const person = { id: 'p1', fullName: 'Sender', fullNameEn: null };
const submitted: Referral = {
  id: 'r1',
  student,
  report: 'What was observed',
  state: 'Submitted',
  sentBy: person,
  sentAt: '2026-01-01T08:00:00Z',
  decidedBy: null,
  decidedAt: null,
  declineReason: null,
  educationalDiagnosisId: null,
  canDecide: true,
};
const accepted: Referral = {
  ...submitted,
  state: 'Accepted',
  decidedBy: person,
  decidedAt: '2026-01-02T08:00:00Z',
  educationalDiagnosisId: 'd1',
  canDecide: false,
};
const diagnosis: EducationalDiagnosis = {
  id: 'd1',
  student,
  purpose: 'FirstDiagnosis',
  state: 'InProgress',
  referralId: 'r1',
  startedBy: person,
  startedAt: '2026-01-02T08:00:00Z',
  consent: null,
  tellGuardian: null,
  tellGuardianBy: null,
  tellGuardianAt: null,
};

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('diagnosis screens', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let confirmed: boolean;
  let asked: number;

  beforeEach(() => {
    confirmed = true;
    asked = 0;
  });

  function configure(permissions: string[]) {
    const granted = new Set(permissions);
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
            { path: 'diagnosis', children: diagnosisRoutes },
            { path: 'forbidden', component: Forbidden },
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
            permissions: () => granted,
            user: () => ({ id: 'u1', mustChangePassword: false }),
            hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
          },
        },
        {
          provide: ConfirmService,
          useValue: { ask: () => (asked++, Promise.resolve(confirmed)) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  /** Opens a page. `scope` answers the supervision request of the routes that ask for it. */
  async function open(url: string, permissions: string[], scope?: object) {
    configure(permissions);
    harness = await RouterTestingHarness.create();
    const navigated = TestBed.inject(Router).navigateByUrl(url);
    if (scope) {
      await settle();
      http.expectOne(SCOPE).flush(scope);
    }
    await navigated;
    await render();
  }

  async function render() {
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
  }

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const url = () => TestBed.inject(Router).url;
  const button = (key: string, root: HTMLElement = el()) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key));

  it.each([
    ['a Supervisor', [SEND], SUPERVISOR, '/diagnosis/referrals/to-decide'],
    ['a sender', [SEND], NOBODY, '/diagnosis/referrals/mine'],
    ['anyone else', [], NOBODY, '/forbidden'],
  ])('starts %s at their own page', async (_who, permissions, scope, expected) => {
    await open('/diagnosis', permissions, scope);
    expect(url()).toBe(expected);
  });

  it('keeps the list to decide from people who are not Supervisors', async () => {
    await open('/diagnosis/referrals/to-decide', [SEND], NOBODY);
    expect(url()).toBe('/forbidden');
  });

  it('shows a Supervisor of several branches the Submitted referrals, with a branch filter', async () => {
    await open('/diagnosis/referrals/to-decide', [], TWO_BRANCHES);
    const request = http.expectOne((r) => r.url === `${API}/referrals`);
    expect(request.request.params.toString()).toBe('state=Submitted&page=1&pageSize=20');
    request.flush({ items: [submitted], page: 1, pageSize: 20, totalCount: 1 });
    await render();
    expect(el().querySelectorAll('.toolbar mat-select').length).toBe(2);
    expect(el().querySelector('td a')!.getAttribute('href')).toBe('/diagnosis/referrals/r1');
    // Not a sender: no "My referrals" in the module menu.
    expect(el().querySelectorAll('#module-nav a').length).toBe(1);
  });

  it('has no branch filter for one branch', async () => {
    await open('/diagnosis/referrals/to-decide', [], SUPERVISOR);
    http
      .expectOne((r) => r.url === `${API}/referrals`)
      .flush({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
      });
    await render();
    expect(el().querySelectorAll('.toolbar mat-select').length).toBe(1);
  });

  it('shows the sender the reason of a declined referral, and no decision buttons', async () => {
    await open('/diagnosis/referrals/r1', [SEND]);
    http.expectOne(`${API}/referrals/r1`).flush({
      ...submitted,
      state: 'Declined',
      declineReason: 'Already assessed',
      decidedBy: person,
      decidedAt: '2026-01-02T08:00:00Z',
      canDecide: false,
    });
    await render();
    expect(el().textContent).toContain('What was observed');
    expect(el().textContent).toContain('Already assessed');
    expect(button('accept.action')).toBeUndefined();
    expect(button('decline.action')).toBeUndefined();
  });

  it('accepts a referral and links to the educational diagnosis', async () => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('accept.action')!.click();
    await render();
    http.expectOne(`${API}/referrals/r1/accept`).flush(accepted);
    await render();
    expect(el().querySelector('a[href="/diagnosis/educational-diagnoses/d1"]')).toBeTruthy();
    expect(button('accept.action')).toBeUndefined();
  });

  it('shows the referral as it is now when someone else decided it first', async () => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('accept.action')!.click();
    await render();
    http
      .expectOne(`${API}/referrals/r1/accept`)
      .flush(
        { code: 'diagnosis.referrals.already_decided' },
        { status: 409, statusText: 'Conflict' },
      );
    http.expectOne(`${API}/referrals/r1`).flush(accepted);
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.referrals.already_decided',
    );
    expect(button('accept.action')).toBeUndefined();
  });

  it('declines only with a reason', async () => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('decline.action')!.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-decline-dialog')!;
    const reason = dialog.querySelector('textarea')!;
    const submit = () => dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    submit();
    http.expectNone(`${API}/referrals/r1/decline`);

    reason.value = ' Already assessed ';
    reason.dispatchEvent(new Event('input'));
    submit();
    const request = http.expectOne(`${API}/referrals/r1/decline`);
    expect(request.request.body).toEqual({ reason: 'Already assessed' });
    request.flush({ ...submitted, state: 'Declined', canDecide: false });
    // The dialog hands over its result after its closing animation.
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(button('decline.action')).toBeUndefined();
    });
  });

  it('sends a referral from the dialog and opens it', async () => {
    configure([SEND]);
    harness = await RouterTestingHarness.create();
    const data: StudentActionTarget = student;
    TestBed.inject(MatDialog).open(ReferDialog, { data });
    await render();
    const dialog = document.querySelector<HTMLElement>('app-refer-dialog')!;
    const submit = () => dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    submit();
    http.expectNone(`${API}/referrals`);

    const report = dialog.querySelector('textarea')!;
    report.value = 'What was observed';
    report.dispatchEvent(new Event('input'));
    submit();
    const request = http.expectOne(`${API}/referrals`);
    expect(request.request.body).toEqual({ studentId: 's1', report: 'What was observed' });
    request.flush(submitted);
    await render();
    expect(url()).toBe('/diagnosis/referrals/r1');
  });

  it('confirms before telling the guardian, and offers no way back afterwards', async () => {
    await open('/diagnosis/educational-diagnoses/d1', [], SUPERVISOR);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();

    confirmed = false;
    button('guardian.yes')!.click();
    await render();
    http.expectNone(`${API}/educational-diagnoses/d1/tell-guardian`);

    confirmed = true;
    button('guardian.yes')!.click();
    await render();
    const request = http.expectOne(`${API}/educational-diagnoses/d1/tell-guardian`);
    expect(request.request.body).toEqual({ tellGuardian: true });
    request.flush({
      ...diagnosis,
      tellGuardian: true,
      tellGuardianBy: person,
      tellGuardianAt: '2026-01-03T08:00:00Z',
    });
    await render();
    expect(asked).toBe(2);
    expect(button('guardian.yes')).toBeUndefined();
    expect(button('guardian.no')).toBeUndefined();
  });

  it('keeps "yes" open after "no", which needs no confirmation', async () => {
    await open('/diagnosis/educational-diagnoses/d1', [], SUPERVISOR);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();
    button('guardian.no')!.click();
    await render();
    http.expectOne(`${API}/educational-diagnoses/d1/tell-guardian`).flush({
      ...diagnosis,
      tellGuardian: false,
      tellGuardianBy: person,
      tellGuardianAt: '2026-01-03T08:00:00Z',
    });
    await render();
    expect(asked).toBe(0);
    expect(button('guardian.no')).toBeUndefined();
    expect(button('guardian.yes')).toBeTruthy();
  });

  it('saves the consent file with its date, and shows the record', async () => {
    await open('/diagnosis/educational-diagnoses/d1', [], SUPERVISOR);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();
    const date = el().querySelector<HTMLInputElement>('#consent-date')!;
    date.value = '2026-01-02';
    date.dispatchEvent(new Event('input'));
    const picker = el().querySelector<HTMLInputElement>('#consent-file')!;
    const choose = (file: File) => {
      Object.defineProperty(picker, 'files', { value: [file], configurable: true });
      picker.dispatchEvent(new Event('change'));
    };

    choose(new File(['x'], 'consent.txt', { type: 'text/plain' }));
    button('consent.save')!.click();
    await render();
    http.expectNone(`${API}/educational-diagnoses/d1/consent`);
    expect(el().textContent).toContain('diagnosis.errors.consent.file_type');

    choose(new File(['x'], 'consent.pdf', { type: 'application/pdf' }));
    button('consent.save')!.click();
    const request = http.expectOne(`${API}/educational-diagnoses/d1/consent`);
    const body = request.request.body as FormData;
    expect(body.get('consentDate')).toBe('2026-01-02');
    expect((body.get('file') as File).name).toBe('consent.pdf');
    request.flush({
      ...diagnosis,
      consent: {
        consentDate: '2026-01-02',
        fileName: 'consent.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1,
        recordedBy: person,
        recordedAt: '2026-01-03T08:00:00Z',
      },
    });
    await render();
    expect(button('consent.pdf')).toBeTruthy();
    expect(button('consent.replace')).toBeTruthy();
    expect(el().querySelector<HTMLInputElement>('#consent-date')!.value).toBe('');
  });
});
