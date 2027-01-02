import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  EffectiveSettingsService,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { ConfirmOptions, ConfirmService } from '@shared';
import { EndedPeriodItem, ErasedStudent, ErasureRequestItem } from '../data-access/erasure.models';
import { SP } from '../data-access/permissions';
import { StudentFile } from '../feature-students/student-file';
import { erasureLeaveGuard } from './erasure-leave.guard';
import { ErasurePage } from './erasure-page';

export const BASE = '/api/v1/students';
export const DECIDES = [SP.erasureRequest, SP.erasureDecide];

export const request: ErasureRequestItem = {
  id: 'r1',
  studentId: 's1',
  studentNameAr: 'سالم خالد',
  studentNameEn: 'Salem Khaled',
  studentNumber: 'RA-1',
  branchId: 'ruh',
  studentStatus: 'Withdrawn',
  askedBy: 'Guardian',
  name: 'خالد محمد',
  relation: 'Father',
  contact: '+966551234567',
  guardianshipProof: null,
  recordedAt: '2026-12-20T08:00:00Z',
  recordedByName: 'Sara',
  recordedByNameEn: null,
  dueOn: '2027-01-19',
  daysLeft: 22,
  extension: null,
  decision: null,
};

export const preview = {
  requestId: 'r1',
  studentId: 's1',
  studentNameAr: 'سالم خالد',
  studentNameEn: 'Salem Khaled',
  goes: ['Rest'],
  stays: ['Medical'],
  medicalKeptUntil: '2036-06-30',
  medicalKeptBecause: 'LawSetsPeriod',
  backupExpiresOn: '2027-03-28',
  isActive: false,
  isOnHold: false,
};

export const erased = (studentId: string, ...recipients: string[]): ErasedStudent => ({
  studentId,
  parts: ['Rest'],
  erasedAt: '2026-12-28T08:00:00Z',
  medicalKeptUntil: '2036-06-30',
  backupExpiresOn: '2027-03-28',
  recipients: recipients.map((name) => ({ kind: 'OutsideCentre', name, nameEn: null })),
});

export const ended = (n: number, own: Partial<EndedPeriodItem> = {}): EndedPeriodItem => ({
  studentId: `s${n}`,
  nameAr: `طالب ${n}`,
  nameEn: `Student ${n}`,
  studentNumber: `RA-${n}`,
  branchId: 'ruh',
  status: 'Withdrawn',
  leftOn: '2021-06-30',
  period: 'Rest',
  endedOn: '2026-06-30',
  parts: ['Rest'],
  hasOpenRequest: false,
  ...own,
});

export const pageOf = <T>(...items: T[]) => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
});

@Component({ template: 'elsewhere' })
class Elsewhere {}

export interface Options {
  permissions?: readonly string[];
  language?: 'ar' | 'en';
  translations?: Translation;
}

/** What the page and the student file need around them, over a mocked API. Keys as texts unless `translations` are given. */
export async function setUp({ permissions = DECIDES, language = 'en', translations }: Options) {
  const confirms = { answer: true };
  const asked: ConfirmOptions[] = [];
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [language]: translations ?? {} },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter([
        { path: 'erasure', component: ErasurePage, canDeactivate: [erasureLeaveGuard] },
        { path: 'elsewhere', component: Elsewhere },
        // Where the student file leads to.
        { path: 'students/erasure', component: Elsewhere },
      ]),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      // What waits for a dialog to close would wait for its animation.
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => true,
          permissionsBranchId: () => 'ruh',
          hasPermission: (p: string) => permissions.includes(p),
          hasPermissionAny: (codes: string[]) => codes.some((c) => permissions.includes(c)),
        },
      },
      {
        provide: BranchContextService,
        useValue: {
          branches: () => [{ id: 'ruh', nameAr: 'الرياض', nameEn: 'Riyadh' }],
          activeBranchId: () => 'ruh',
        },
      },
      {
        provide: EffectiveSettingsService,
        useValue: {
          // West of UTC, where a day read as a moment would be the day before.
          timeZone: () => 'America/New_York',
          dateFormat: () => 'dd/MM/yyyy',
          calendar: () => 'gregorian',
        },
      },
      {
        provide: ConfirmService,
        useValue: {
          ask: (options: ConfirmOptions) => (asked.push(options), Promise.resolve(confirms.answer)),
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  return { confirms, asked, http: TestBed.inject(HttpTestingController) };
}

/** Clicks and types on what `root` gives, and answers the requests of the screen. `draw` runs the change detection. */
export function hands(http: HttpTestingController, root: () => ParentNode, draw: () => void) {
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      draw();
      await new Promise<void>((resolve) => setTimeout(resolve));
    }
    draw();
  };
  /** Opens the menu "More" of the title bar, when it is there. */
  const openMore = async () => {
    root().querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]')?.click();
    await settle();
    return [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
  };
  const button = (label: string, scope: ParentNode = root()) =>
    [...scope.querySelectorAll('button')].find((b) => b.textContent!.includes(label));
  return {
    settle,
    button,
    dialog: () => document.querySelector<HTMLElement>('mat-dialog-container')!,
    press: async (label: string, scope?: ParentNode) => {
      const found = button(label, scope);
      if (!found) throw new Error(`No button "${label}"`);
      found.click();
      await settle();
    },
    /** What the menu "More" offers. It is closed again. */
    offered: async (): Promise<string[]> => {
      const names = (await openMore()).map((item) => item.textContent!.trim());
      document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
      await settle();
      return names;
    },
    choose: async (label: string) => {
      const found = (await openMore()).find((item) => item.textContent!.includes(label));
      if (!found) throw new Error(`Not in the menu: "${label}"`);
      found.click();
      await settle();
    },
    type: async (selector: string, value: string) => {
      const input = document.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    },
    /** Ticks the radio button or the checkbox with this value or name. */
    tick: async (selector: string) => {
      document.querySelector<HTMLInputElement>(selector)!.click();
      await settle();
    },
    submit: async () => {
      document
        .querySelector('mat-dialog-container form')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    },
    /** The one request to this address, which is waited for. */
    sent: async (url: string) => {
      await settle();
      return http.expectOne((r) => r.url === url);
    },
    answer: async (url: string, body: unknown) => {
      await settle();
      http.expectOne((r) => r.url === url).flush(body as object);
      await settle();
    },
  };
}

/** The page over a mocked API, with its first list answered. */
export async function openErasure(
  options: Options & { requests?: ErasureRequestItem[]; tab?: string } = {},
) {
  const { http, asked, confirms } = await setUp(options);
  const router = TestBed.inject(Router);
  // As the app does when it starts: only then does the router hear of Back.
  router.setUpLocationChangeListener();
  const harness = await RouterTestingHarness.create('/elsewhere');
  await harness.navigateByUrl(`/erasure${options.tab ? `?tab=${options.tab}` : ''}`);
  const el = harness.fixture.nativeElement as HTMLElement;
  const on = hands(
    http,
    () => el,
    () => harness.detectChanges(),
  );
  await on.settle();
  if (!options.tab) {
    await on.answer(`${BASE}/erasure-requests`, pageOf(...(options.requests ?? [request])));
  }
  const go = async (url: string) => {
    const gone = await router.navigateByUrl(url);
    await on.settle();
    return gone;
  };
  return {
    ...on,
    el,
    http,
    asked,
    confirms,
    url: () => router.url,
    /** Whether the page let go. */
    go,
    leave: () => go('/elsewhere'),
    /** The button of the browser. */
    back: async () => {
      TestBed.inject(Location).back();
      await on.settle();
    },
  };
}

/**
 * The file of student `s1` over a mocked API, after `setUp`, with all that it reads answered but what is about an erasure. `own` is what the
 * test needs of the student.
 */
export async function openStudentFile(http: HttpTestingController, own: object) {
  const fixture = TestBed.createComponent(StudentFile);
  fixture.componentRef.setInput('id', 's1');
  const el = fixture.nativeElement as HTMLElement;
  const on = hands(
    http,
    () => el,
    () => fixture.detectChanges(),
  );
  const student = {
    ...{ id: 's1', studentNumber: 'RA-1', branchId: 'ruh', status: 'Withdrawn' },
    ...{ fullNameAr: 'سالم خالد', fullNameEn: 'Salem Khaled', dateOfBirth: '2016-03-10' },
    ...{ idType: 'NationalId', idNumber: '1', hasPhoto: false, previousSchools: [] },
    ...{ address: {}, passport: {}, social: {}, noor: {} },
    ...own,
  };
  await on.settle();
  // The suspensions are read once the student is there.
  for (let i = 0; i < 2; i++) {
    for (const r of http.match((q) => !q.url.includes('/erasure-'))) {
      r.flush(r.request.url === `${BASE}/s1` ? student : []);
    }
    await on.settle();
  }
  return { ...on, el };
}
