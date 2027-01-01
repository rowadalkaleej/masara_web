import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import {
  APP_CONFIG,
  EffectiveSettingsService,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ConfirmService } from '@shared';
import { StudentDetails } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { providePermissions, signIn } from '../testing';
import { FilePersonal } from './file-personal';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';

const LIST = '/api/v1/students/lists/nationalities';
const NAMES = '/api/v1/students/lists/names';
const saudi = { id: 'n1', nameAr: 'السعودية', nameEn: 'Saudi' };
/** No longer to be chosen: only their names can be asked for. */
const formerNationality = { id: 'n2', nameAr: 'جنسية سابقة', nameEn: 'Former nationality' };
const formerCountry = { id: 'n3', nameAr: 'دولة سابقة', nameEn: 'Former country' };
const named = [saudi, formerNationality, formerCountry];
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

async function open({ manages = false, own = {} as Partial<StudentDetails> } = {}) {
  const asked: string[] = [];
  const confirms = { answer: true };
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: { students: { fields: { inactiveEntry: '{{name}} (inactive)' } } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      providePermissions(),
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
  await signIn(manages ? [SP.studentsManage] : []);
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(FilePersonal);
  fixture.componentRef.setInput('student', { ...student, ...own });
  fixture.componentRef.setInput('loading', false);
  await fixture.whenStable();
  /** Answers the names that are asked for, and the list to choose from. */
  const answerLists = async () => {
    for (const r of http.match((q) => q.url === NAMES)) {
      if (r.cancelled) continue;
      const ids = r.request.params.getAll('ids')!;
      r.flush(named.filter(({ id }) => ids.includes(id)));
    }
    http.match(LIST).forEach((r) => r.flush([{ ...saudi, code: 'SA' }]));
    await fixture.whenStable();
  };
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
  const optionsOf = async (id: string) => {
    el.querySelector<HTMLElement>(`#${id}`)!.click();
    await fixture.whenStable();
    // The one that was closed before may still fade.
    const list = [...document.querySelectorAll('[role=listbox]')].at(-1)!;
    const options = [...list.querySelectorAll('mat-option')].map(words);
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await fixture.whenStable();
    return options;
  };
  return {
    ...{ fixture, el, http, asked, confirms, answerLists },
    ...{ valueOf, button, click, type, optionsOf, words },
  };
}

describe('the personal data of a student', () => {
  it('is not edited while the file is read again, and then over the version that was read', async () => {
    const { fixture, el, http, button, click, type, answerLists } = await open({ manages: true });
    await answerLists();
    const edit = button('students.file.edit')!;
    edit.focus();
    fixture.componentRef.setInput('loading', true);
    await fixture.whenStable();
    await click('students.file.edit');
    expect(el.querySelector('form')).toBeNull();
    expect(document.activeElement).toBe(edit);
    expect(edit.getAttribute('aria-disabled')).toBe('true');

    fixture.componentRef.setInput('student', { ...student, version: 4 });
    fixture.componentRef.setInput('loading', false);
    await fixture.whenStable();
    expect(document.activeElement).toBe(edit);
    await click('students.file.edit');
    await answerLists();
    await type('#birthCity', 'جدة');
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const sent = http.expectOne({ method: 'PUT', url: '/api/v1/students/s1' });
    expect(sent.request.headers.get('If-Match')).toBe('"4"');
  });

  it('is text for who may only view it, with a dash for what is empty', async () => {
    const { el, valueOf, button, answerLists } = await open();
    await answerLists();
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

  it('names a nationality and a birth country that are no longer active', async () => {
    const { valueOf, answerLists } = await open({
      own: { nationalityId: 'n2', birthCountryId: 'n3' },
    });
    // A dash would say that nothing is recorded.
    expect(valueOf('students.fields.nationality')).toBe('');
    await answerLists();
    expect(valueOf('students.fields.nationality')).toBe('Former nationality');
    expect(valueOf('students.fields.birthCountry')).toBe('Former country');
  });

  it('says when a country has no name, and tries again', async () => {
    const { fixture, el, http, valueOf } = await open({ own: { birthCountryId: 'n3' } });
    const names = () => http.expectOne((r) => r.url === NAMES);
    names().flush(null, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    expect(valueOf('students.fields.nationality')).toBe('audit.nameUnavailable');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await fixture.whenStable();
    names().flush([saudi]);
    await fixture.whenStable();
    expect(valueOf('students.fields.nationality')).toBe('Saudi');
    expect(valueOf('students.fields.birthCountry')).toBe('audit.gone');
  });

  it('keeps an inactive nationality and birth country in the form, each in its own field', async () => {
    const { el, http, answerLists, click, type, optionsOf, words } = await open({
      manages: true,
      own: { nationalityId: 'n2', birthCountryId: 'n3' },
    });
    await answerLists();
    await click('students.file.edit');
    await answerLists();
    // Only now is it known which of them the list leaves out.
    await answerLists();
    expect(words(el.querySelector('#nationalityId'))).toBe('Former nationality (inactive)');
    expect(words(el.querySelector('#birthCountryId'))).toBe('Former country (inactive)');
    expect(await optionsOf('nationalityId')).toEqual(['Saudi', 'Former nationality (inactive)']);
    expect(await optionsOf('birthCountryId')).toEqual([
      ...['—', 'Saudi', 'Former country (inactive)'],
    ]);
    await type('#birthCity', 'Jeddah');
    await click('common.save');
    const sent = http.expectOne({ method: 'PUT', url: '/api/v1/students/s1' });
    expect(sent.request.body).toMatchObject({ nationalityId: 'n2', birthCountryId: 'n3' });
  });

  it('marks nothing in the form when both are active', async () => {
    const { answerLists, click, optionsOf } = await open({
      manages: true,
      own: { birthCountryId: 'n1' },
    });
    await click('students.file.edit');
    await answerLists();
    expect(await optionsOf('nationalityId')).toEqual(['Saudi']);
    expect(await optionsOf('birthCountryId')).toEqual(['—', 'Saudi']);
  });

  it('opens as a form for who may change it, and is text again once it is saved', async () => {
    const { fixture, el, http, button, click, type } = await open({ manages: true });
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    await click('students.file.edit');
    expect(el.querySelector<HTMLInputElement>('#nameAr-first')!.value).toBe('سالم');
    expect(document.activeElement).toBe(el.querySelector('#nameAr-first'));
    expect(el.querySelector<HTMLInputElement>('#idNumber')!.disabled).toBe(true);
    expect(button('common.save')!.matches(':disabled')).toBe(false);
    expect(canBePressed(button('common.save')!)).toBe(false);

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

  it('is sent once, with "Cancel" waiting too, and keeps the focus on "Save" when it is refused', async () => {
    const { http, el, button, click, type } = await open({ manages: true });
    await click('students.file.edit');
    await type('#birthCity', 'Jeddah');
    button('common.save')!.focus();
    await click('common.save');
    expectFocusWaitsOn('common.save');
    await click('common.cancel');
    await click('common.save');
    expect(el.querySelector('form')).not.toBeNull();
    http
      .expectOne({ method: 'PUT', url: '/api/v1/students/s1' })
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await vi.waitFor(() => expect(canBePressed(expectFocusOn('common.save'))).toBe(true));
  });

  it('can be saved when only the box about friends was changed', async () => {
    const { fixture, el, button, click } = await open({ manages: true });
    await click('students.file.edit');
    el.querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await fixture.whenStable();
    expect(canBePressed(button('common.save')!)).toBe(true);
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
