import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@core';
import { TRANSLOCO_LOADER, Translation, TranslocoLoader } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { openEducation } from './testing';

const EDUCATION = '/api/v1/education';
const reading = { id: 's1', code: 's1', nameAr: 'القراءة', nameEn: 'Reading', isActive: true };
const teacher = {
  ...{ userId: 't1', fullName: 'Mona', fullNameEn: null, email: 'mona@school.test' },
  ...{ employeeCode: null, isActive: true, primarySubjectId: 's1' },
  ...{ subjects: [reading], grades: [], specializations: [] },
  // The reader works in Riyadh and Jeddah.
  branchIds: ['ruh', 'dmm'],
};

describe('the page of a teacher', () => {
  async function open() {
    const page = await openEducation(
      '/education/teachers/t1',
      ['education.structure.view', 'education.teachers.view', 'education.teachers.manage'],
      'en',
    );
    (await page.requestTo(`${EDUCATION}/branches/ruh/teachers/t1`)).flush(teacher);
    await page.tick();
    return page;
  }

  it('says that a branch in which the reader does not work cannot be named here', async () => {
    const { el } = await open();
    const branches = [...el.querySelectorAll('dt')].find((dt) =>
      dt.textContent.includes('education.teachers.branches'),
    )!.nextElementSibling!;
    expect([...branches.children].map((b) => b.textContent.trim())).toEqual([
      'Riyadh',
      'audit.nameUnavailable',
    ]);
  });

  /** Edits the subjects, whose names are not there yet. */
  async function openTheForm() {
    const page = await open();
    const { el, http, tick } = page;
    const primary = () => el.querySelector('#spec-primary')!.textContent.trim();
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent.includes('education.teachers.editSpecialization'))!
      .click();
    await tick();
    const fail = async () => {
      // The fields of the subjects and the grades look up their own names, by id.
      http
        .expectOne(
          (r) => r.url === `${EDUCATION}/subjects/lookup` && r.params.get('limit') === '500',
        )
        .flush(null, { status: 503, statusText: 'Unavailable' });
      await tick();
    };
    return { ...page, primary, fail };
  }

  it('says when the subjects to choose the main one from could not be named', async () => {
    const { primary, fail } = await openTheForm();
    expect(primary()).toBe('…');
    await fail();
    expect(primary()).toBe('audit.nameUnavailable');
  });

  it('says so in the language that the user switches to, once its texts are there', async () => {
    const { primary, fail, tick } = await openTheForm();
    await fail();
    const texts = new Subject<Translation>();
    vi.spyOn(TestBed.inject<TranslocoLoader>(TRANSLOCO_LOADER), 'getTranslation').mockReturnValue(
      texts,
    );
    const switched = TestBed.inject(LanguageService).use('ar');
    await tick();
    texts.next({ audit: { nameUnavailable: 'الاسم غير متاح' } });
    texts.complete();
    await switched;
    await tick();
    expect(primary()).toBe('الاسم غير متاح');
  });
});
