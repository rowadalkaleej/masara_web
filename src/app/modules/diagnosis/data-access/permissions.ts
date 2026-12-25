/** Diagnosis permission codes. Being a Supervisor is not one: see `SpecialEducationScopeService` in '@core'. */
export const DP = {
  referralsSend: 'diagnosis.referrals.send',
  /** The parent area, where a guardian sees their children. Of the Students module. */
  myChildrenView: 'students.my_children.view',
} as const;

/** The system roles whose holders can be on a student's care team. */
export const CARE_TEAM_ROLES = ['teacher', 'specialist'];
