import { openEducation } from '../feature-teachers/testing';

const component = (id: string, sequence: number) => ({
  ...{ id, termSequence: 1, sequence, nameAr: id, nameEn: id, maxMark: 10 },
});
const scale = {
  ...{ gradeSubjectId: 'gs1', gradeId: 'gr1', subjectId: 's1', programId: null },
  ...{ subjectCode: 'AR', subjectNameAr: 'القراءة', subjectNameEn: 'Reading', subjectSequence: 1 },
  ...{ maxMark: 100, passMark: 50, creditHours: null, weight: null, resultLayout: null },
  ...{ effectiveLayout: 'Numeric', version: 1 },
  components: [component('c1', 1), component('c2', 2)],
};

describe('the scale of a subject', () => {
  it('gives the focus of a removed component to the next one, and after the last one to "Add"', async () => {
    const { el, answer, tick } = await openEducation('/education/grade-subjects/gs1/scale', [
      'education.structure.view',
      'education.structure.manage',
    ]);
    await answer(scale, '/api/v1/education/grade-subjects/gs1/scale');
    const remove = () =>
      el.querySelector<HTMLButtonElement>('button[aria-label^="education.scale.removeComponent"]')!;
    const press = async () => {
      remove().focus();
      remove().click();
      await tick();
    };
    const names = [...el.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('input, button')].map((e) => e.getAttribute('aria-label')),
    );
    expect(names).toEqual(
      ['1', '2'].map((number) => [
        `education.scale.term · ${number}`,
        `education.scale.nameAr · ${number}`,
        `education.scale.nameEn · ${number}`,
        `education.scale.componentMax · ${number}`,
        `education.scale.removeComponent · ${number}`,
      ]),
    );
    const [ar, en] = ['Ar', 'En'].map((l) => el.querySelector(`[formcontrolname=name${l}]`)!);
    expect([ar.getAttribute('dir'), en.getAttribute('dir')]).toEqual(['rtl', 'ltr']);
    await press();
    expect(document.activeElement).toBe(remove());
    await press();
    expect(remove()).toBeNull();
    const add = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('education.scale.addComponent'),
    );
    expect(document.activeElement).toBe(add);
  });
});
