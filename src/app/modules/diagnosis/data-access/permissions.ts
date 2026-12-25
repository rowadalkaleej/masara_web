/** Diagnosis permission codes. Being a Supervisor is not one: see `SpecialEducationScopeService` in '@core'. */
export const DP = {
  referralsSend: 'diagnosis.referrals.send',
} as const;

/** The system roles whose holders can be on a student's care team. */
export const CARE_TEAM_ROLES = ['teacher', 'specialist'];
