import { Provider, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import {
  AuthService,
  BranchContextService,
  EffectiveSettingsService,
  LanguageService,
  MyBranch,
  provideTheme,
} from '@core';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { vi } from 'vitest';
import {
  AbsenceItem,
  AbsencePerson,
  CalendarSettings,
  DayOffItem,
  Page,
  RoomItem,
} from '../data-access/models';
import { P } from '../data-access/permissions';
import { SchedulingApi } from '../data-access/scheduling.api';

const branch = (id: string, nameAr: string, nameEn: string): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr,
  nameEn,
  isActive: true,
  roles: [],
});
export const riyadh = branch('ruh', 'الرياض', 'Riyadh');
export const jeddah = branch('jed', 'جدة', 'Jeddah');

export const ALL = [P.branchCalendarManage, P.roomsManage, P.absencesManage];

export const settings: CalendarSettings = {
  schoolDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
  schoolDayMinutes: 330,
  version: 7,
};
export const speech: RoomItem = { id: 'r1', name: 'غرفة النطق', isActive: true, version: 3 };
export const oldRoom: RoomItem = { id: 'r2', name: 'Old room', isActive: false, version: 4 };
export const nationalDay: DayOffItem = {
  id: 'd1',
  nameAr: 'اليوم الوطني',
  nameEn: 'National Day',
  startDate: '2026-09-23',
  endDate: '2026-09-24',
};
export const absence: AbsenceItem = {
  id: 'a1',
  teacherId: 'u1',
  teacherName: 'نورة سعد',
  teacherNameEn: 'Noura Saad',
  startDate: '2027-01-10',
  endDate: '2027-01-10',
};
export const noura: AbsencePerson = { id: 'u1', fullName: 'نورة سعد', fullNameEn: 'Noura Saad' };

export const pageOf = <T>(...items: T[]): Page<T> => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
});

/** What the API answers when it refuses, for one field when it names it, with the other members of the answer. */
export const refusal = (
  code: string,
  status = 409,
  field?: string,
  fieldCode = '',
  args?: Record<string, unknown>,
) => ({
  status,
  code,
  title: '',
  errors: field ? [{ field, code: fieldCode }] : undefined,
  args,
});

/** The refusal of a name that a deactivated Room has. */
export const takenByInactive = ({ id, name }: RoomItem) =>
  refusal('iep.rooms.name_taken_inactive', 409, undefined, '', { roomId: id, roomName: name });

/** The API service with an answer for every read and write; a test replaces those it is about. */
function fakeApi(own: Partial<Record<keyof SchedulingApi, unknown>> = {}) {
  return {
    calendarSettings: vi.fn(() => of(settings)),
    setSchoolDays: vi.fn(() => of(settings)),
    setSchoolDayLength: vi.fn(() => of(settings)),
    rooms: vi.fn(() => of([speech, oldRoom])),
    room: vi.fn(() => of(speech)),
    addRoom: vi.fn(() => of(speech)),
    renameRoom: vi.fn(() => of(speech)),
    deactivateRoom: vi.fn(() => of(undefined)),
    activateRoom: vi.fn(() => of(undefined)),
    daysOff: vi.fn(() => of([nationalDay])),
    removeDayOff: vi.fn(() => of(undefined)),
    absences: vi.fn(() => of([absence])),
    absencePeople: vi.fn(() => of(pageOf(noura))),
    removeAbsence: vi.fn(() => of(undefined)),
    addTimeOff: vi.fn(() => of({})),
    ...own,
  };
}

export interface RenderOptions {
  api?: Partial<Record<keyof SchedulingApi, unknown>>;
  /** All three unless given. */
  permissions?: readonly string[];
  /** The active branch; Riyadh unless given. */
  branch?: MyBranch | null;
  inputs?: Record<string, unknown>;
  /** For a dialog: what it was opened with. */
  data?: unknown;
  language?: 'ar' | 'en';
  translations?: Translation;
  timeZone?: string;
  providers?: Provider[];
}

/** A screen with the API service mocked. English and untranslated keys unless `translations` are given. Test helper only. */
export async function render<T>(screen: Type<T>, options: RenderOptions = {}) {
  const language = options.language ?? 'en';
  const active = signal<MyBranch | null>(options.branch === undefined ? riyadh : options.branch);
  const permissions = options.permissions ?? ALL;
  const ref = { close: vi.fn(), disableClose: false };
  TestBed.configureTestingModule({
    imports: [
      screen,
      TranslocoTestingModule.forRoot({
        langs: { [language]: options.translations ?? {} },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter([]),
      provideTheme(),
      { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      { provide: SchedulingApi, useValue: fakeApi(options.api) },
      { provide: MatDialogRef, useValue: ref },
      { provide: MAT_DIALOG_DATA, useValue: options.data },
      { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.includes(p) } },
      {
        provide: BranchContextService,
        useValue: { activeBranch: active, activeBranchId: () => active()?.id ?? null },
      },
      {
        provide: EffectiveSettingsService,
        useValue: {
          timeZone: () => options.timeZone ?? 'Asia/Riyadh',
          dateFormat: () => 'dd/MM/yyyy',
          calendar: () => 'gregorian',
        },
      },
      ...(options.providers ?? []),
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  const fixture = TestBed.createComponent(screen);
  for (const [name, value] of Object.entries(options.inputs ?? {})) {
    fixture.componentRef.setInput(name, value);
  }
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    ref,
    settle,
    switchTo: async (to: MyBranch | null) => {
      active.set(to);
      await settle();
    },
    type: (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    },
    press: async (label: string) => {
      const button = buttonIn(el, label);
      if (!button) throw new Error(`No button "${label}"`);
      button.click();
      await settle();
    },
    submit: async (selector = 'form') => {
      el.querySelector(selector)!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    },
  };
}

/** The button with this text or accessible name. */
export function buttonIn(scope: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll('button')].find(
    (b) => b.textContent!.trim() === label || b.getAttribute('aria-label') === label,
  );
}

/** The errors shown, at the fields and beside the form. */
export const alertsIn = (scope: ParentNode): string[] =>
  [...scope.querySelectorAll('[role="alert"]')].map((e) => e.textContent!.trim());
