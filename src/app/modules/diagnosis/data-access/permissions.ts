/** Diagnosis permission codes (diagnosis plan, implementation.md §6). */
export const DP = {
  definitionsManage: 'diagnosis.definitions.manage',
  recordsView: 'diagnosis.records.view',
  recordsViewAssigned: 'diagnosis.records.view_assigned',
  recordsManage: 'diagnosis.records.manage',
  recordsVerify: 'diagnosis.records.verify',
  recordsSuggest: 'diagnosis.records.suggest',
  attachmentsView: 'diagnosis.attachments.view',
  careTeamManage: 'diagnosis.care_team.manage',
  evaluationsView: 'diagnosis.evaluations.view',
  evaluationsManage: 'diagnosis.evaluations.manage',
  evaluationsFill: 'diagnosis.evaluations.fill',
  evaluationsApprove: 'diagnosis.evaluations.approve',
  catalogView: 'catalog.view',
  catalogReview: 'catalog.definitions.review',
  catalogDevelopmentManage: 'catalog.development.manage',
} as const;

/** Anyone who may read the diagnosis catalogue (the API's readers rule). */
export const CATALOGUE_READERS: readonly string[] = [
  DP.definitionsManage,
  DP.catalogView,
  DP.recordsView,
  DP.recordsViewAssigned,
  DP.recordsManage,
  DP.recordsSuggest,
  DP.evaluationsView,
  DP.evaluationsManage,
  DP.evaluationsFill,
];

/** Anyone who may see a student's Diagnosis tab. */
export const TAB_READERS: readonly string[] = [
  DP.recordsView,
  DP.recordsViewAssigned,
  DP.recordsManage,
  DP.recordsSuggest,
  DP.recordsVerify,
  DP.careTeamManage,
  DP.evaluationsView,
  DP.evaluationsManage,
  DP.evaluationsFill,
  DP.evaluationsApprove,
];

export const TASK_HOLDERS: readonly string[] = [
  DP.evaluationsFill,
  DP.evaluationsManage,
  DP.evaluationsApprove,
];
