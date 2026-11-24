/** Catalog permission codes (requirements §4). */
export const P = {
  view: 'catalog.view',
  diagnosesManage: 'catalog.diagnoses.manage',
  developmentManage: 'catalog.development.manage',
  measurementManage: 'catalog.measurement.manage',
  servicesManage: 'catalog.services.manage',
  review: 'catalog.definitions.review',
  branchServicesView: 'catalog.branch_services.view',
  branchServicesManage: 'catalog.branch_services.manage',
} as const;
