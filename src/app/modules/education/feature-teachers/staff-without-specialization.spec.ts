import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { buttonIn } from '../feature-scheduling/testing';
import { VIEW, openEducation as open } from './testing';

const PAGE = '/education/staff-without-specialization';
const listOf = (branch: string) =>
  `/api/v1/education/branches/${branch}/staff-without-specialization`;
const huda = {
  ...{ userId: 'u4', fullName: 'هدى سالم', fullNameEn: 'Huda Salem' },
  ...{ employeeCode: 'E-4', isSpecialist: false },
};
const omar = {
  ...{ userId: 'u2', fullName: 'عمر علي', fullNameEn: null },
  ...{ employeeCode: null, isSpecialist: true },
};
const mona = { ...omar, userId: 'u1', fullName: 'منى سعد', employeeCode: 'E-7' };

describe('the staff without a specialization', () => {
  afterEach(() => localStorage.clear());

  it('each open where it is set: a teacher on their page, a specialist in the list', async () => {
    const { el, answer, rows } = await open(PAGE, VIEW, 'en');
    await answer([huda, omar, mona], listOf('ruh'));
    expect(el.textContent).toContain('Riyadh');
    const links = rows().map((r) =>
      decodeURIComponent(r.querySelector('a')!.getAttribute('href')!),
    );
    expect(links).toEqual([
      '/education/teachers/u4',
      '/education/specialists?search=عمر علي',
      '/education/specialists?search=E-7',
    ]);
    expect(rows()[0].textContent).toContain('Huda Salem');
    expect(rows()[0].textContent).toContain('withoutSpecialization.teacher');
    expect(rows()[1].textContent).toContain('عمر علي');
    expect(rows()[1].textContent).toContain('withoutSpecialization.specialist');
  });

  it('follow the branch, and never stand under the name of another one', async () => {
    const { el, answer, context, requestTo, tick } = await open(PAGE, VIEW);
    await answer([huda], listOf('ruh'));
    expect(el.textContent).toContain('هدى سالم');
    context.select('jed');
    const asked = await requestTo(listOf('jed'));
    await tick();
    expect(el.textContent).toContain('جدة');
    expect(el.textContent).not.toContain('هدى سالم');
    asked.flush([omar]);
    await tick();
    expect(el.textContent).toContain('عمر علي');
  });

  it('can be tried again when they could not be loaded, and do not look empty', async () => {
    const { el, requestTo, answer, tick, rows } = await open(PAGE, VIEW);
    (await requestTo(listOf('ruh'))).flush(null, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(el.textContent).not.toContain('withoutSpecialization.empty');
    buttonIn(el, 'common.retry')!.click();
    await answer([huda], listOf('ruh'));
    expect(rows()).toHaveLength(1);
  });

  it('say when there are none', async () => {
    const { el, answer } = await open(PAGE, VIEW);
    await answer([], listOf('ruh'));
    expect(el.textContent).toContain('education.withoutSpecialization.empty');
  });

  it('are not for who may not see the teachers', async () => {
    await open(PAGE, ['education.structure.view']);
    expect(TestBed.inject(Router).url).toBe('/forbidden');
  });
});
