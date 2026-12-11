import { EvaluationItem, StudentDiagnosis, StudentRights } from '../data-access/models';
import { canMove } from '../feature-student-diagnoses/diagnoses-card';
import { share } from './comparison';
import { answered, defaultDecision, emptyAnswer } from './evaluation-workspace';

const rights = (over: Partial<StudentRights>): StudentRights => ({
  canView: true,
  limited: false,
  canManage: false,
  canSuggest: false,
  canVerify: false,
  canViewAttachments: false,
  canManageCareTeam: false,
  canViewEvaluations: false,
  canManageEvaluations: false,
  canFill: false,
  canApprove: false,
  ...over,
});

describe('evaluation and record rules in the web', () => {
  it('defaults a weak point to the IEP when required, else to monitoring, keeping a saved decision', () => {
    const item = { decision: null, required: true } as EvaluationItem;
    expect(defaultDecision(item)).toBe('AddToIep');
    expect(defaultDecision({ ...item, required: false })).toBe('Monitor');
    expect(defaultDecision({ ...item, decision: 'NoAction' })).toBe('NoAction');
  });

  it('counts an answer once it has a score (0 included), a number, a not-assessed state or a note', () => {
    expect(answered(emptyAnswer())).toBe(false);
    expect(answered({ ...emptyAnswer(), score: 0 })).toBe(true);
    expect(answered({ ...emptyAnswer(), score: 7 })).toBe(true);
    expect(answered({ ...emptyAnswer(), resultState: 'NotApplicable' })).toBe(true);
    expect(answered({ ...emptyAnswer(), resultState: 'Scored' })).toBe(false);
  });

  it('offers confirming only to a verifier and other moves only to a manager', () => {
    const r = { status: 'Suspected' } as StudentDiagnosis;
    expect(canMove(r, 'Confirmed', rights({ canManage: true }))).toBe(false);
    expect(canMove(r, 'Confirmed', rights({ canVerify: true }))).toBe(true);
    expect(canMove(r, 'RuledOut', rights({ canVerify: true }))).toBe(false);
    expect(canMove(r, 'RuledOut', rights({ canManage: true }))).toBe(true);
    expect(
      canMove({ status: 'RuledOut' } as StudentDiagnosis, 'Confirmed', rights({ canVerify: true })),
    ).toBe(false);
  });

  it('shows the share at mastery as a whole percent', () => {
    expect(share(1, 3)).toBe(33);
    expect(share(0, 0)).toBe(0);
  });
});
