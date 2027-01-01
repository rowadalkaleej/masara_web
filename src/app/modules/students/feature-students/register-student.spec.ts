import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { DEFINITION_TYPES } from '@core';
import { addNewGuardian, overMockedApi, signIn, typeIn } from '../testing';
import { RegisterStudent } from './register-student';

describe('registering a student', () => {
  async function open() {
    const { imports, providers } = overMockedApi();
    TestBed.configureTestingModule({
      imports,
      providers: [
        ...providers,
        // The lists of the enrolment.
        {
          ...{ provide: DEFINITION_TYPES, multi: true },
          useValue: ['grade', 'program'].map((name) => ({
            ...{ type: `education.${name}`, api: `/education/${name}s` },
            ...{ route: `/education/${name}s`, labelKey: name },
          })),
        },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    await signIn();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RegisterStudent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    http
      .match('/api/v1/students/lists/nationalities')
      .forEach((r) => r.flush([{ id: 'n1', code: 'SA', nameAr: 'سعودي', nameEn: 'Saudi' }]));
    await fixture.whenStable();
    const press = async (key: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent.includes(key))!.click();
      await fixture.whenStable();
    };
    const choose = async (id: string, option: string) => {
      el.querySelector<HTMLElement>(`#${id}`)!.click();
      await fixture.whenStable();
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((o) => o.textContent.includes(option))!
        .click();
      await fixture.whenStable();
    };
    return { el, http, press, choose, settle: () => fixture.whenStable() };
  }

  it('sends the issue and the expiry date of the ID of a new guardian', async () => {
    const { http, press, choose } = await open();
    await typeIn('nameAr-first', 'سالم');
    await typeIn('nameAr-family', 'الحربي');
    await typeIn('idNumber', '1098765432');
    await typeIn('dateOfBirth', '2015-03-01');
    await choose('gender', 'profile.male');
    await choose('nationalityId', 'سعودي');

    await press('students.guardians.add');
    await addNewGuardian({ issued: '2021-04-02', expires: '2031-04-01' });
    await press('students.register.save');
    const sent = http.expectOne({ method: 'POST', url: '/api/v1/students' });
    expect(sent.request.body.guardians).toHaveLength(1);
    expect(sent.request.body.guardians[0].parent.person).toMatchObject({
      ...{ firstNameAr: 'خالد', idIssueDate: '2021-04-02', idExpiryDate: '2031-04-01' },
    });
  });

  describe('gives the focus of a removed one to the next one, and after the last one to "Add"', () => {
    async function removeBoth(
      { el, settle }: Awaited<ReturnType<typeof open>>,
      addName: string,
      names: string[],
    ) {
      const add = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(addName))!;
      const removes = () => [
        ...el.querySelectorAll<HTMLButtonElement>('button[aria-label^="common.remove"]'),
      ];
      const press = async () => {
        removes()[0].focus();
        removes()[0].click();
        await settle();
      };
      expect(removes().map((b) => b.getAttribute('aria-label'))).toEqual(names);
      await press();
      expect(removes()).toHaveLength(1);
      expect(document.activeElement).toBe(removes()[0]);
      await press();
      expect(document.activeElement).toBe(add);
    }

    it('guardians', async () => {
      const page = await open();
      for (let i = 0; i < 2; i++) {
        await page.press('students.guardians.add');
        await addNewGuardian({ issued: '2021-04-02', expires: '2031-04-01' });
      }
      await removeBoth(page, 'students.guardians.add', [
        'common.remove · خالد الحربي',
        'common.remove · خالد الحربي',
      ]);
    });

    it('previous schools', async () => {
      const page = await open();
      for (const name of ['النور', 'الأمل']) {
        await page.press('students.previousSchools.add');
        await typeIn('school-schoolName', name);
        document
          .querySelector('app-previous-school-dialog form')!
          .dispatchEvent(new Event('submit', { cancelable: true }));
        await page.settle();
      }
      await removeBoth(page, 'students.previousSchools.add', [
        'common.remove · النور',
        'common.remove · الأمل',
      ]);
    });
  });
});
