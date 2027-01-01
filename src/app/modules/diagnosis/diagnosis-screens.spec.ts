import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, StudentActionTarget, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { EducationalDiagnosis, ReDiagnosisOptions, Referral } from './data-access/models';
import { diagnosisRoutes } from './diagnosis.routes';
import { ReferDialog } from './feature-referrals/refer-dialog';

@Component({ template: 'forbidden' })
class Forbidden {}

@Component({ template: 'unavailable' })
class Unavailable {}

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
  startsReDiagnosis: false,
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
  earlierConsents: [],
  tellGuardian: null,
  tellGuardianBy: null,
  tellGuardianAt: null,
  submittedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancelReason: null,
  weakPointLine: 7,
  isLineOverridden: false,
  isHiddenFromGuardian: false,
  canHide: false,
  sections: [],
  canEdit: true,
  canApprove: false,
  result: null,
  previousDiagnosisId: null,
  newlyLinked: null,
  version: 7,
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
            { path: 'unavailable', component: Unavailable },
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

  it.each(['/diagnosis', '/diagnosis/referrals/to-decide?state=all'])(
    'sends nobody to the forbidden page when the supervision request fails: %s can be tried again',
    async (address) => {
      configure([SEND]);
      harness = await RouterTestingHarness.create();
      const router = TestBed.inject(Router);
      const first = router.navigateByUrl(address);
      await settle();
      http.expectOne(SCOPE).flush(null, { status: 503, statusText: 'Unavailable' });
      await first;
      expect(router.parseUrl(url()).queryParams).toEqual({ returnUrl: address });
      expect(url()).toMatch(/^\/unavailable\?/);

      const again = router.navigateByUrl(address);
      await settle();
      http.expectOne(SCOPE).flush(SUPERVISOR);
      await again;
      expect(url()).toMatch(/^\/diagnosis\/referrals\/to-decide/);
    },
  );

  it('shows a Supervisor of several branches the Submitted referrals, with a branch filter', async () => {
    await open('/diagnosis/referrals/to-decide', [], TWO_BRANCHES);
    const request = http.expectOne((r) => r.url === `${API}/referrals`);
    expect(request.request.params.toString()).toBe('state=Submitted&page=1&pageSize=20');
    request.flush({ items: [submitted], page: 1, pageSize: 20, totalCount: 1 });
    await render();
    expect(el().querySelectorAll('.toolbar mat-select').length).toBe(2);
    expect(el().querySelector('td a')!.getAttribute('href')).toBe('/diagnosis/referrals/r1');
    // Not a sender: no "My referrals" in the module menu.
    expect([...el().querySelectorAll('#module-nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/diagnosis/referrals/to-decide',
      '/diagnosis/sections/to-reassign',
    ]);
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
    button('accept.action')!.focus();
    button('accept.action')!.click();
    await render();
    expect(asked).toBe(1);
    expectFocusWaitsOn('accept.action');
    button('accept.action')!.click();
    await render();
    expect(asked).toBe(1);
    const request = http.expectOne(`${API}/referrals/r1/accept`);
    expect(request.request.body).toBeNull();
    request.flush(accepted);
    await render();
    expect(el().querySelector('a[href="/diagnosis/educational-diagnoses/d1"]')).toBeTruthy();
    expect(button('accept.action')).toBeUndefined();
    // The buttons are gone: the title of the page has it.
    expectFocusOn('diagnosis.referrals.title');
  });

  it.each([
    ['diagnosis.referrals.already_decided', 'diagnosis.errors.referrals.already_decided'],
    [
      'diagnosis.educational_diagnoses.already_open',
      'diagnosis.errors.educational_diagnoses.already_open',
    ],
    ['common.concurrency_conflict', 'definitions.errors.concurrency_conflict'],
    ['common.duplicate', 'definitions.errors.duplicate'],
  ])('says why and loads the referral again when accepting answers %s', async (code, message) => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('accept.action')!.click();
    await render();
    http
      .expectOne(`${API}/referrals/r1/accept`)
      .flush({ code }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${API}/referrals/r1`).flush(accepted);
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain(message);
    expect(button('accept.action')).toBeUndefined();
    expect(button('decline.action')).toBeUndefined();
  });

  it('keeps Decline when the student left before the referral was accepted', async () => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('accept.action')!.click();
    await render();
    http
      .expectOne(`${API}/referrals/r1/accept`)
      .flush({ code: 'diagnosis.referrals.student_left' }, { status: 409, statusText: 'Conflict' });
    http
      .expectOne(`${API}/referrals/r1`)
      .flush({ ...submitted, student: { ...student, status: 'Withdrawn' } });
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.referrals.accept.studentLeft',
    );
    expect(el().querySelector('app-dx-student-status')!.textContent).toContain('Withdrawn');
    expect(button('decline.action')).toBeTruthy();
  });

  it('hides a referral that is out of reach once it is loaded again', async () => {
    await open('/diagnosis/referrals/r1', []);
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    button('accept.action')!.click();
    await render();
    http
      .expectOne(`${API}/referrals/r1/accept`)
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    http
      .expectOne(`${API}/referrals/r1`)
      .flush({ code: 'diagnosis.referrals.not_found' }, { status: 404, statusText: 'Not Found' });
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('referrals.not_found');
    expect(button('accept.action')).toBeUndefined();
  });

  describe('of a student who has an approved diagnosis', () => {
    const OPTIONS = `${API}/students/s1/re-diagnosis-options`;
    const ACCEPT = `${API}/referrals/r1/accept`;
    const again: Referral = { ...submitted, startsReDiagnosis: true };
    const options: ReDiagnosisOptions = {
      fromDiagnosisId: 'd0',
      approvedAt: '2025-03-12T08:00:00Z',
      checklists: [
        {
          checklistId: 'cl2',
          name: { ar: 'تقييم النطق', en: 'Speech assessment' },
          usedVersion: 2,
          newerVersion: 3,
        },
      ],
      openDiagnosisId: null,
      hasHiddenSections: false,
    };
    const dialog = () => document.querySelector<HTMLElement>('app-start-re-diagnosis-dialog');

    /** Presses Accept on the page, which opens the dialog. */
    async function accept() {
      await open('/diagnosis/referrals/r1', []);
      http.expectOne(`${API}/referrals/r1`).flush(again);
      await render();
      button('accept.action')!.click();
      await render();
    }

    async function confirmInDialog() {
      http.expectOne(OPTIONS).flush(options);
      await render();
      button('accept.action', dialog()!)!.click();
    }

    it('is accepted with the choices of a re-diagnosis', async () => {
      await accept();
      expect(asked).toBe(0);
      http.expectOne(OPTIONS).flush(options);
      await render();
      const text = dialog()!.textContent;
      expect(text).toContain('diagnosis.referrals.accept.title');
      expect(text).toContain('diagnosis.referrals.accept.reDiagnosis');
      expect(text).toContain('diagnosis.reDiagnosis.start.copies');
      // The page does not know whether a due date is set.
      expect(text).toContain('diagnosis.reDiagnosis.start.clearsAnyDate');
      expect(
        dialog()!.querySelector('a[href="/diagnosis/educational-diagnoses/d0"]')!.textContent,
      ).toContain('12/03/2025');

      dialog()!.querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
      await render();
      http.expectNone(ACCEPT);
      button('accept.action', dialog()!)!.click();
      const request = http.expectOne(ACCEPT);
      expect(request.request.body).toEqual({ useNewVersionOf: ['cl2'] });
      request.flush(accepted);
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(el().querySelector('a[href="/diagnosis/educational-diagnoses/d1"]')).toBeTruthy();
      });
      expect(button('accept.action')).toBeUndefined();
      expect(url()).toBe('/diagnosis/referrals/r1');
    });

    it('stays as it is when the dialog is cancelled', async () => {
      await accept();
      http.expectOne(OPTIONS).flush(options);
      await render();
      button('common.cancel', dialog()!)!.click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      http.expectNone(ACCEPT);
      expect(button('accept.action')).toBeTruthy();
    });

    it.each([
      ['diagnosis.referrals.already_decided', 'diagnosis.errors.referrals.already_decided'],
      [
        'diagnosis.educational_diagnoses.already_open',
        'diagnosis.errors.educational_diagnoses.already_open',
      ],
      ['common.concurrency_conflict', 'definitions.errors.concurrency_conflict'],
      ['diagnosis.referrals.student_left', 'diagnosis.referrals.accept.studentLeft'],
    ])('says why on the page and loads the referral again on %s', async (code, message) => {
      await accept();
      await confirmInDialog();
      http.expectOne(ACCEPT).flush({ code }, { status: 409, statusText: 'Conflict' });
      const reload = await vi.waitFor(() => http.expectOne(`${API}/referrals/r1`));
      reload.flush({ ...again, canDecide: false });
      await render();
      expect(dialog()).toBeNull();
      expect(el().querySelector('[role=alert]')!.textContent).toContain(message);
      expect(button('accept.action')).toBeUndefined();
    });

    it('can be accepted again when a checklist is not in the last approved diagnosis', async () => {
      await accept();
      await confirmInDialog();
      http
        .expectOne(ACCEPT)
        .flush(
          { code: 'diagnosis.educational_diagnoses.checklist_not_used' },
          { status: 400, statusText: 'Bad Request' },
        );
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(el().querySelector('[role=alert]')!.textContent).toContain('checklist_not_used');
      });
      button('accept.action')!.click();
      await render();
      http.expectOne(OPTIONS);
    });

    it('is hidden when the student moved out of reach meanwhile', async () => {
      await accept();
      http
        .expectOne(OPTIONS)
        .flush({ code: 'diagnosis.students.not_found' }, { status: 404, statusText: 'Not Found' });
      const reload = await vi.waitFor(() => http.expectOne(`${API}/referrals/r1`));
      reload.flush(
        { code: 'diagnosis.referrals.not_found' },
        { status: 404, statusText: 'Not Found' },
      );
      await render();
      expect(el().querySelector('[role=alert]')!.textContent).toContain('referrals.not_found');
      expect(button('accept.action')).toBeUndefined();
    });
  });
  it.each(['diagnosis.referrals.already_decided', 'common.concurrency_conflict'])(
    'closes the decline dialog and loads the referral again when declining answers %s',
    async (code) => {
      await open('/diagnosis/referrals/r1', []);
      http.expectOne(`${API}/referrals/r1`).flush(submitted);
      await render();
      button('decline.action')!.click();
      await render();
      const dialog = document.querySelector<HTMLElement>('app-decline-dialog')!;
      const reason = dialog.querySelector('textarea')!;
      reason.value = 'Already assessed';
      reason.dispatchEvent(new Event('input'));
      dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      http
        .expectOne(`${API}/referrals/r1/decline`)
        .flush({ code }, { status: 409, statusText: 'Conflict' });
      const again = await vi.waitFor(() => http.expectOne(`${API}/referrals/r1`));
      again.flush(accepted);
      await render();
      expect(el().querySelector('[role=alert]')).toBeTruthy();
      expect(button('decline.action')).toBeUndefined();
    },
  );

  it('says that a page is loading until its record arrives', async () => {
    await open('/diagnosis/referrals/r1', []);
    expect(el().querySelector('[role=status]')!.textContent).toContain('common.loading');
    http.expectOne(`${API}/referrals/r1`).flush(submitted);
    await render();
    expect(el().querySelector('[role=status]')).toBeNull();

    TestBed.resetTestingModule();
    await open('/diagnosis/educational-diagnoses/d1', []);
    expect(el().querySelector('[role=status]')!.textContent).toContain('common.loading');
    http
      .expectOne(`${API}/educational-diagnoses/d1`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(el().querySelector('[role=status]')).toBeNull();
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
    await open('/diagnosis/educational-diagnoses/d1', []);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();

    confirmed = false;
    button('guardian.yes')!.click();
    await render();
    http.expectNone(`${API}/educational-diagnoses/d1/tell-guardian`);

    confirmed = true;
    button('guardian.yes')!.focus();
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
    expect(expectFocusOn('diagnosis.guardian.title').tagName).toBe('H2');
  });

  it('sends the version with the guardian choice, and loads the diagnosis again on a conflict', async () => {
    await open('/diagnosis/educational-diagnoses/d1', []);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();
    expect(el().querySelector('app-tag')!.textContent).toContain('states.InProgress');
    button('guardian.no')!.click();
    await render();
    const first = http.expectOne(`${API}/educational-diagnoses/d1/tell-guardian`);
    expect(first.request.headers.get('If-Match')).toBe('"7"');
    first.flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${API}/educational-diagnoses/d1`).flush({ ...diagnosis, version: 8 });
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('concurrency_conflict');

    button('guardian.no')!.click();
    await render();
    const second = http.expectOne(`${API}/educational-diagnoses/d1/tell-guardian`);
    expect(second.request.headers.get('If-Match')).toBe('"8"');
  });

  it('keeps "yes" open after "no", which needs no confirmation', async () => {
    await open('/diagnosis/educational-diagnoses/d1', []);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();
    button('guardian.no')!.focus();
    button('guardian.no')!.click();
    await render();
    expectFocusWaitsOn('guardian.no');
    button('guardian.no')!.click();
    button('guardian.yes')!.click();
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

  it('gives the focus of "no" to "yes", which stays', async () => {
    await open('/diagnosis/educational-diagnoses/d1', []);
    http.expectOne(`${API}/educational-diagnoses/d1`).flush(diagnosis);
    await render();
    button('guardian.no')!.focus();
    button('guardian.no')!.click();
    await render();
    http
      .expectOne(`${API}/educational-diagnoses/d1/tell-guardian`)
      .flush({ ...diagnosis, tellGuardian: false, tellGuardianBy: person });
    await render();
    expectFocusOn('guardian.yes');
  });

  it('saves the consent file with its date, and shows the record', async () => {
    await open('/diagnosis/educational-diagnoses/d1', []);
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
    const refused = http.expectOne(`${API}/educational-diagnoses/d1/consent`);
    expect(refused.request.headers.get('If-Match')).toBe('"7"');
    refused.flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${API}/educational-diagnoses/d1`).flush({ ...diagnosis, version: 8 });
    await render();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('concurrency_conflict');

    // The date and file stay filled in, so saving again is enough.
    button('consent.save')!.click();
    const request = http.expectOne(`${API}/educational-diagnoses/d1/consent`);
    expect(request.request.headers.get('If-Match')).toBe('"8"');
    const body = request.request.body as FormData;
    expect(body.get('consentDate')).toBe('2026-01-02');
    expect((body.get('file') as File).name).toBe('consent.pdf');
    request.flush({
      ...diagnosis,
      consent: {
        id: 'c1',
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
