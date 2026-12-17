/** Diagnosis permission codes (Diagnosis v2 step 1, backend.md §1). */
export const DP = {
  /** Read the categories and diagnoses: every staff role (P2). */
  definitionsView: 'diagnosis.definitions.view',
  /** Create, edit, move, order, activate and delete them: the Special Education Supervisor (P1, O1). */
  definitionsManage: 'diagnosis.definitions.manage',
} as const;

/** Anyone who may open the module's screens (the API's readers rule: view or manage). */
export const READERS: readonly string[] = [DP.definitionsView, DP.definitionsManage];

export const AUDIT_VIEW = 'audit.view';
