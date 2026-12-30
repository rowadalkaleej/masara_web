import { GuardianDiagnosis, GuardianDiagnosisPage } from './data-access/guardian-models';
import { MY_CHILD, childDiagnosis, childPage, openMyChild } from './testing/open-my-child';

const PAGE = `${MY_CHILD}/diagnosis`;
const T = 'diagnosis.myDiagnosis';
const notFound = { status: 404, statusText: 'Not Found' };

/** The pages above this one, as its header names them. */
const pagesAbove = (el: Element) =>
  [...el.querySelectorAll('app-page-header nav a')].map((a) => [
    a.textContent!.trim(),
    a.getAttribute('href'),
  ]);

describe("a guardian's page of their child's diagnosis", () => {
  async function open(answer: Partial<GuardianDiagnosisPage> | null = {}) {
    const opened = await openMyChild();
    if (answer) {
      opened.http.expectOne(PAGE).flush({ ...childPage, ...answer });
      await opened.render();
    }
    return {
      ...opened,
      records: () => [...opened.el.querySelectorAll<HTMLElement>('.record')],
    };
  }

  it('stands under the page of the child', async () => {
    const { el } = await open();
    expect(pagesAbove(el)).toEqual([
      ['nav.myChildren', '/my-children'],
      ['طالب', '/my-children/s1'],
    ]);
  });

  it('has the student information, also when there is nothing else', async () => {
    const { el } = await open({ medicalDiagnoses: [], educationalDiagnoses: [] });
    for (const text of ['طالب', 'RA-1', 'توحد', '7788', '01/05/2027']) {
      expect(el.textContent).toContain(text);
    }
    expect(el.textContent).toContain(`${T}.noMedical`);
    expect(el.textContent).toContain(`${T}.noEducational`);
  });

  it('has the medical diagnoses with what their report says', async () => {
    const { records } = await open();
    expect(records()).toHaveLength(1);
    const text = records()[0].textContent!;
    for (const expected of [
      'التوحد',
      'diagnosis.medical.states.Current',
      'نمائي',
      'المستوى الأول',
      'diagnosis.medical.severities.Mild',
      '02/11/2025',
      'diagnosis.medical.bodyTypes.GovernmentHospital',
      'مستشفى الملك فهد',
      'د. ليلى',
      'R-55',
      '05/11/2025',
      'Speech sessions',
    ]) {
      expect(text).toContain(expected);
    }
  });

  describe('opening a file', () => {
    const FILE = `${MY_CHILD}/medical-files/f1`;

    it('asks for it only when it is pressed, and saves it under its name', async () => {
      const urls = { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() };
      vi.stubGlobal('URL', Object.assign(URL, urls));
      const saved: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(`${this.href} ${this.download}`);
      });
      try {
        const { http, records, button, render } = await open();
        expect(records()[0].textContent).toContain('diagnosis.files.kinds.Report');
        http.expectNone(FILE);
        button('report.pdf')!.click();
        http.expectOne(FILE).flush(new Blob(['x'], { type: 'application/pdf' }));
        await render();
        expect(saved).toEqual(['blob:1 report.pdf']);
      } finally {
        click.mockRestore();
        vi.unstubAllGlobals();
      }
    });

    it('says so and shows what is left when the school has hidden it meanwhile', async () => {
      const { http, el, records, button, render } = await open();
      button('report.pdf')!.click();
      http.expectOne(FILE).flush(new Blob(['{}']), notFound);
      await render();
      http.expectOne(PAGE).flush({
        ...childPage,
        medicalDiagnoses: [{ ...childPage.medicalDiagnoses[0], files: [] }],
      });
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain(
        'diagnosis.errors.medical_files.not_found',
      );
      expect(records()).toHaveLength(1);
      expect(button('report.pdf')).toBeUndefined();
    });
  });

  it('leads to each approved educational diagnosis', async () => {
    const { el } = await open();
    const link = el.querySelector('a[href="/my-children/s1/diagnosis/e1"]')!;
    expect(link.textContent).toContain('diagnosis.educational.purposes.FirstDiagnosis');
    expect(link.closest('li')!.textContent).toContain('12/03/2026');
  });

  it('is refused for a student who is not their child', async () => {
    const { http, el, render } = await open(null);
    http.expectOne(PAGE).flush({ code: 'diagnosis.students.not_found' }, notFound);
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(`${T}.notFound`);
    expect(el.querySelectorAll('.card')).toHaveLength(0);
  });

  it('can be tried again when it could not be loaded', async () => {
    const { http, button, records, render } = await open(null);
    http.expectOne(PAGE).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    http.expectOne(PAGE).flush(childPage);
    await render();
    expect(records()).toHaveLength(1);
  });
});

describe("a guardian's page of an approved educational diagnosis", () => {
  const ONE = `${MY_CHILD}/educational-diagnoses/e1`;

  async function open(answer: Partial<GuardianDiagnosis> | null = {}) {
    const opened = await openMyChild('/e1');
    if (answer) {
      opened.http.expectOne(ONE).flush({ ...childDiagnosis, ...answer });
      await opened.render();
    }
    const part = (selector: string) => opened.el.querySelector<HTMLElement>(selector)!;
    return { ...opened, part };
  }

  it('stands under the diagnosis page of the child', async () => {
    const { el } = await open();
    expect(pagesAbove(el)).toEqual([
      ['nav.myChildren', '/my-children'],
      ['layout.childPage', '/my-children/s1'],
      ['diagnosis.studentPage.title', '/my-children/s1/diagnosis'],
    ]);
  });

  it('starts with the result in plain words', async () => {
    const { part } = await open();
    const text = part('.result').textContent!;
    expect(text).toContain('12/03/2026');
    expect(text).toContain('اضطراب طيف التوحد');
    expect(text).toContain('diagnosis.approval.degrees.Moderate');
    expect(text).toContain(`${T}.outcomes.Eligible`);
    expect(text).toContain('Small groups');
  });

  it('has per section its strengths, needs, scores and percentages', async () => {
    const { el, part } = await open();
    expect(el.querySelectorAll('app-my-section-card')).toHaveLength(1);
    const text = part('app-my-section-card').textContent!;
    for (const expected of [
      'النطق',
      'Likes stories',
      'Longer sentences',
      'Calm in class',
      'Good progress',
      'اختبار ذكاء',
      'Total',
      '85',
    ]) {
      expect(text).toContain(expected);
    }
    const percentages = [...el.querySelectorAll('.percentages > div')].map((d) =>
      [...d.children].map((c) => c.textContent!.trim()).join(' '),
    );
    expect(percentages).toEqual([
      'اللغة 67%',
      'الصوت diagnosis.sections.checklists.nothingToCount',
      'الاستماع 33%',
    ]);
  });

  it('has the weak points first, each with its score and what the school decided', async () => {
    const { el, part } = await open();
    const weak = part('.weak-points');
    expect(weak.querySelectorAll('li')).toHaveLength(1);
    expect(weak.textContent).toContain('يسمي الصور');
    expect(weak.querySelector('.score')!.textContent).toContain(`${T}.outOfTen`);
    expect(weak.querySelector('.score')!.textContent).toContain('مساعدة جزئية');
    expect(weak.textContent).toContain('With two pictures');
    expect(weak.textContent).toContain(`${T}.decisions.AddToIep`);
    expect(weak.textContent).toContain('Start with animals');
    const all = [...el.querySelectorAll('.weak-points, .other-skills')];
    expect(all.map((e) => e.classList.contains('weak-points'))).toEqual([true, false]);
  });

  it('has the other skills with an answer, and leaves out the items without one', async () => {
    const { el, part } = await open();
    const other = part('.other-skills');
    expect(other.querySelectorAll('li')).toHaveLength(1);
    expect(other.textContent).toContain('يركز');
    expect(other.textContent).toContain('20');
    expect(other.textContent).toContain('15');
    expect(other.textContent).toContain('دقائق');
    expect(el.textContent).not.toContain('يقفز');
  });

  it('is refused when it is not approved, hidden, or of another student', async () => {
    const { http, el, render } = await open(null);
    http.expectOne(ONE).flush({ code: 'diagnosis.educational_diagnoses.not_found' }, notFound);
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(`${T}.notFound`);
    expect(el.querySelectorAll('.card')).toHaveLength(0);
  });
});
