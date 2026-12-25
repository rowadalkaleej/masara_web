import { DiagnosisResult, EducationalDiagnosis } from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import { API, diagnosis, openSection, sara } from './testing/sections';

const DIAGNOSIS = `${API}/educational-diagnoses/e1`;

const result: DiagnosisResult = {
  category: { id: 'c1', code: 'ASD', nameAr: 'اضطراب طيف التوحد', nameEn: 'Autism spectrum' },
  degree: 'Moderate',
  recommendations: 'Small groups',
  outcome: 'UnderObservation',
  reviewDate: '2026-09-01',
  approvedBy: sara,
  approvedAt: '2026-03-12T08:00:00Z',
};
const approved: EducationalDiagnosis = {
  ...diagnosis,
  state: 'Approved',
  canEdit: false,
  submittedAt: '2026-03-10T08:00:00Z',
  sections: [{ ...openSection, state: 'Signed', canFill: false }],
  result,
};

async function open(answer: EducationalDiagnosis = approved) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
  opened.http.expectOne(DIAGNOSIS).flush(answer);
  await opened.render();
  return {
    ...opened,
    card: () => opened.el.querySelector<HTMLElement>('app-diagnosis-result-card')!,
  };
}

describe('an approved educational diagnosis', () => {
  it('shows its result, and who approved it and when', async () => {
    const { el, card } = await open();
    expect(el.textContent).toContain('diagnosis.educational.states.Approved');
    expect(el.querySelector('.state-note')!.textContent).toContain(
      'diagnosis.educational.approvedNote',
    );
    const text = card().textContent!;
    expect(text).toContain('اضطراب طيف التوحد');
    expect(text).toContain('diagnosis.approval.degrees.Moderate');
    expect(text).toContain('diagnosis.approval.outcomes.UnderObservation');
    expect(text).toContain('01/09/2026');
    expect(text).toContain('Small groups');
    expect(text).toContain('سارة');
    expect(text).toContain('12/03/2026');
  });

  it('shows no review date for another outcome, and says when the degree is not recorded', async () => {
    const { card } = await open({
      ...approved,
      result: { ...result, outcome: 'NotEligible', reviewDate: null, degree: null },
    });
    expect(card().textContent).toContain('diagnosis.approval.outcomes.NotEligible');
    expect(card().textContent).not.toContain('diagnosis.approval.reviewDate');
    expect(card().querySelector('.degree')!.textContent!.trim()).toBe('—');
  });

  it('leaves no form or button', async () => {
    const { el } = await open();
    expect(el.querySelectorAll('.content form')).toHaveLength(0);
    expect(el.querySelectorAll('.content button')).toHaveLength(0);
    expect(el.querySelector('a[href$="/review"]')).toBeNull();
  });
});

describe('the way to the review of an educational diagnosis', () => {
  const REVIEW = 'a[href="/diagnosis/educational-diagnoses/e1/review"]';

  it('is offered on a Submitted diagnosis to whoever may approve it', async () => {
    const { el } = await open({ ...diagnosis, state: 'Submitted', canApprove: true });
    expect(el.querySelector(REVIEW)!.textContent).toContain('diagnosis.approval.open');
    expect(el.querySelector('app-diagnosis-result-card')).toBeNull();
  });

  it('is not offered to anyone else', async () => {
    const { el } = await open({ ...diagnosis, state: 'Submitted', canEdit: false });
    expect(el.querySelector(REVIEW)).toBeNull();
  });
});
