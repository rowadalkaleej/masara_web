/** Catalog permission codes (requirements §4). */
export const P = {
  view: 'catalog.view',
  developmentManage: 'catalog.development.manage',
  measurementManage: 'catalog.measurement.manage',
  servicesManage: 'catalog.services.manage',
  specialEducationManage: 'catalog.special_education.manage',
  review: 'catalog.definitions.review',
  auditView: 'audit.view',
  branchServicesView: 'catalog.branch_services.view',
  branchServicesManage: 'catalog.branch_services.manage',
} as const;
