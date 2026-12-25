import { MedicalDiagnosisItem, StudentDiagnosisPage } from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import { API, sara, student } from './testing/sections';

const medical: MedicalDiagnosisItem = {
  id: 'm1',
  diagnosis: { id: 'd1', code: 'HEAR', nameAr: 'ضعف السمع', nameEn: 'Hearing loss' },
  category: { id: 'c2', code: 'SENS', nameAr: 'حسي', nameEn: 'Sensory' },
  subtype: null,
  severity: 'Severe',
  reportCode: null,
  diagnosedOn: null,
  bodyType: null,
  bodyName: null,
  professionalName: null,
  reportNumber: null,
  reportDate: null,
  recommendations: null,
  notes: null,
  state: 'Current',
  enteredBy: sara,
  enteredAt: '2026-02-01T08:00:00Z',
  noLongerAppliesBy: null,
  noLongerAppliesAt: null,
  version: 3,
  report: 'Missing',
  reportExpectedOn: null,
  files: [],
  isHiddenFromGuardian: false,
};
const page: StudentDiagnosisPage = {
  student,
  canEdit: false,
  canAdd: false,
  canOpenFiles: false,
  canAcceptUploads: false,
  canHide: false,
  facts: {
    noorCategory: null,
    disabilityCardNumber: null,
    disabilityCardExpiry: null,
    updatedBy: null,
    updatedAt: null,
    version: null,
  },
  current: {
    category: { id: 'c1', code: 'ASD', nameAr: 'اضطراب طيف التوحد', nameEn: 'Autism spectrum' },
    degree: 'Moderate',
    educationalDiagnosisId: 'e1',
    approvedAt: '2026-03-12T08:00:00Z',
  },
  reDiagnosis: null,
  medicalDiagnoses: [medical],
};

async function open(answer: StudentDiagnosisPage) {
  const { http, el, render } = await openDiagnosis('/diagnosis/students/s1');
  http.expectOne(`${API}/students/s1/medical-diagnoses`).flush(answer);
  await render();
  return el.querySelector<HTMLElement>('app-current-category-card')!;
}

describe("the student's current category and degree", () => {
  it('are those of the approved diagnosis they link to', async () => {
    const card = await open(page);
    expect(card.textContent).toContain('اضطراب طيف التوحد');
    expect(card.textContent).toContain('diagnosis.approval.degrees.Moderate');
    expect(card.textContent).toContain('12/03/2026');
    expect(card.querySelector('a')!.getAttribute('href')).toBe(
      '/diagnosis/educational-diagnoses/e1',
    );
  });

  it('can be a category without a degree', async () => {
    const card = await open({ ...page, current: { ...page.current!, degree: null } });
    expect(card.querySelector('.degree')!.textContent!.trim()).toBe('—');
  });

  it('are never those of a medical diagnosis', async () => {
    const card = await open({ ...page, current: null });
    expect(card.textContent).toContain('diagnosis.current.none');
    expect(card.textContent).not.toContain('حسي');
    expect(card.querySelector('a')).toBeNull();
  });
});
