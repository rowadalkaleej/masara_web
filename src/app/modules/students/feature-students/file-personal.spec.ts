import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import {
  APP_CONFIG,
  AuthService,
  EffectiveSettingsService,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ConfirmService } from '@shared';
import { StudentDetails } from '../data-access/models';
import { FilePersonal } from './file-personal';

const LIST = '/api/v1/students/lists/nationalities';
const student = {
  id: 's1',
  version: 3,
  studentNumber: 'RA1000000000',
  fullNameAr: 'سالم خالد الحربي',
  fullNameEn: 'Salem Khaled Alharbi',
  nameAr: { first: 'سالم', father: 'خالد', grandfather: null, family: 'الحربي' },
  nameEn: { first: 'Salem', father: 'Khaled', grandfather: null, family: 'Alharbi' },
  gender: 'Male',
  nationalityId: 'n1',
  birthCountryId: null,
  idType: 'NationalId',
  idNumber: '1000000000',
  dateOfBirth: '2016-03-10',
  primaryLanguage: 'Other',
  primaryLanguageOther: 'Urdu',
  mobile: '+966555550123',
  address: { city: 'Riyadh', postalCode: '12345' },
  passport: {},
  social: { hasFriendsOfSameAge: true, leisureActivities: ['Drawing', 'Swimming'] },
  noor: {},
  notes: null,
} as unknown as StudentDetails;

async function open({ manages = false } = {}) {
  const asked: string[] = [];
  const confirms = { answer: true };
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: { accessToken: signal(null), hasPermission: () => manages },
      },
      {
        provide: EffectiveSettingsService,
        useValue: {
          timeZone: signal('Asia/Riyadh'),
          dateFormat: signal('dd/MM/yyyy'),
          calendar: signal('gregorian'),
          weekStart: signal('sunday'),
        },
      },
      {
        provide: ConfirmService,
        useValue: {
          ask: ({ titleKey }: { titleKey: string }) => (
            asked.push(titleKey),
            Promise.resolve(confirms.answer)
          ),
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use('en');
  localStorage.removeItem('masara.lang');
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(FilePersonal);
  fixture.componentRef.setInput('student', student);
  await fixture.whenStable();
  http.expectOne(LIST).flush([{ id: 'n1', code: 'SA', nameAr: 'السعودية', nameEn: 'Saudi' }]);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const words = (e: Element | null | undefined) => e?.textContent?.replace(/\s+/g, ' ').trim();
  const valueOf = (label: string) =>
    words([...el.querySelectorAll('dt')].find((dt) => words(dt) === label)?.nextElementSibling);
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find((b) => words(b) === name);
  const click = async (name: string) => {
    button(name)!.click();
    await fixture.whenStable();
  };
  const type = async (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return { fixture, el, http, asked, confirms, valueOf, button, click, type };
}

describe('the personal data of a student', () => {
  it('is text for who may only view it, with a dash for what is empty', async () => {
    const { el, valueOf, button } = await open();
    expect(el.querySelector('input, textarea, mat-select, mat-checkbox')).toBeNull();
    expect(button('students.file.edit')).toBeUndefined();
    expect(valueOf('students.fields.nameAr')).toBe('سالم خالد الحربي');
    expect(valueOf('students.fields.nameEn')).toBe('Salem Khaled Alharbi');
    expect(valueOf('students.fields.gender')).toBe('profile.male');
    expect(valueOf('students.fields.nationality')).toBe('Saudi');
    expect(valueOf('students.fields.birthCountry')).toBe('—');
    expect(valueOf('students.fields.idType')).toBe('students.idTypes.NationalId');
    expect(valueOf('students.fields.dateOfBirth')).toMatch(/^10\/03\/2016 ?Jumada II 1, 1437 AH$/);
    expect(valueOf('students.fields.idIssueDate')).toBe('—');
    expect(valueOf('students.fields.primaryLanguage')).toBe('students.languages.Other');
    expect(valueOf('students.fields.primaryLanguageOther')).toBe('Urdu');
    expect(valueOf('students.fields.passportNumber')).toBe('—');
    expect(valueOf('students.fields.mobile')).toBe('0555550123');
    expect(valueOf('students.fields.email')).toBe('—');
    expect(valueOf('students.address.city')).toBe('Riyadh');
    expect(valueOf('students.fields.noorUsername')).toBe('—');
    expect(valueOf('students.fields.hasFriendsOfSameAge')).toBe('students.yes');
    expect(valueOf('students.fields.leisureActivities')).toBe('Drawing and Swimming');
    expect(valueOf('students.fields.notes')).toBe('—');
  });

  it('opens as a form for who may change it, and is text again once it is saved', async () => {
    const { fixture, el, http, button, click, type } = await open({ manages: true });
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    await click('students.file.edit');
    expect(el.querySelector<HTMLInputElement>('#nameAr-first')!.value).toBe('سالم');
    expect(document.activeElement).toBe(el.querySelector('#nameAr-first'));
    expect(el.querySelector<HTMLInputElement>('#idNumber')!.disabled).toBe(true);
    expect(button('common.save')!.disabled).toBe(true);

    await type('#birthCity', 'Jeddah');
    await click('common.save');
    const sent = http.expectOne({ method: 'PUT', url: '/api/v1/students/s1' });
    expect(sent.request.headers.get('If-Match')).toBe('"3"');
    expect(sent.request.body).toMatchObject({ birthCity: 'Jeddah', idNumber: '1000000000' });
    sent.flush({ ...student, birthCity: 'Jeddah', version: 4 });
    await fixture.whenStable();
    expect(changed).toHaveBeenCalledOnce();
    expect(el.querySelector('form')).toBeNull();
    expect(document.activeElement).toBe(button('students.file.edit'));
  });

  it('does not write the whole name under its parts, as the title of the file has it', async () => {
    const { el, click } = await open({ manages: true });
    await click('students.file.edit');
    expect(el.textContent).not.toContain('سالم خالد الحربي');
  });

  it('asks before Cancel throws away what was typed, and only then', async () => {
    const { el, asked, confirms, button, click, type } = await open({ manages: true });
    await click('students.file.edit');
    await click('common.cancel');
    expect(asked).toEqual([]);
    expect(document.activeElement).toBe(button('students.file.edit'));

    await click('students.file.edit');
    await type('#birthCity', 'Jeddah');
    confirms.answer = false;
    await click('common.cancel');
    expect(asked).toEqual(['common.unsavedTitle']);
    expect(el.querySelector<HTMLInputElement>('#birthCity')!.value).toBe('Jeddah');

    confirms.answer = true;
    await click('common.cancel');
    expect(el.querySelector('form')).toBeNull();
    await click('students.file.edit');
    expect(el.querySelector<HTMLInputElement>('#birthCity')!.value).toBe('');
  });

  it('keeps what was typed when the file is read again, and takes the rest from it', async () => {
    const { fixture, el, http, click, type } = await open({ manages: true });
    await click('students.file.edit');
    await type('#birthCity', 'Jeddah');
    fixture.componentRef.setInput('student', {
      ...student,
      version: 4,
      idNumber: '1000000001',
      birthRegion: 'Makkah',
    });
    await fixture.whenStable();
    const value = (id: string) => el.querySelector<HTMLInputElement>(id)!.value;
    expect(value('#birthCity')).toBe('Jeddah');
    expect(value('#idNumber')).toBe('1000000001');
    expect(value('#birthRegion')).toBe('Makkah');

    await click('common.save');
    const sent = http.expectOne({ method: 'PUT', url: '/api/v1/students/s1' });
    expect(sent.request.headers.get('If-Match')).toBe('"4"');
  });

  it('can be saved when only the box about friends was changed', async () => {
    const { fixture, el, button, click } = await open({ manages: true });
    await click('students.file.edit');
    el.querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await fixture.whenStable();
    expect(button('common.save')!.disabled).toBe(false);
  });

  it('has the same sections as text and as a form', async () => {
    const { el, click } = await open({ manages: true });
    const sections = () =>
      [...el.querySelectorAll('nav button')].map((entry) => entry.textContent!.trim());
    const expected = [
      'students.sections.name',
      'students.sections.identity',
      'students.sections.passport',
      'students.sections.contact',
      'students.sections.noor',
      'students.sections.social',
    ];
    expect(sections()).toEqual(expected);
    await click('students.file.edit');
    expect(sections()).toEqual(expected);
  });
});
