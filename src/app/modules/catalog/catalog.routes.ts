import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import {
  definitionRoutes,
  loadDefinitionOverview,
  loadModuleHistory,
  loadModuleLayout,
} from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import * as C from './configs/catalog-configs';
import { P } from './data-access/permissions';

const AUDIT_VIEW = 'audit.view';

const NAV: ModuleNavGroup[] = [
  { links: [{ labelKey: 'catalog.nav.overview', route: '/catalog', exact: true }] },
  {
    labelKey: 'catalog.nav.specialEducation',
    links: [
      { labelKey: 'catalog.medicalCategories.title', route: '/catalog/medical-categories' },
      { labelKey: 'catalog.medicalDiagnoses.title', route: '/catalog/medical-diagnoses' },
    ],
  },
  {
    labelKey: 'catalog.nav.support',
    links: [{ labelKey: 'catalog.supportLevels.title', route: '/catalog/support-levels' }],
  },
  {
    labelKey: 'catalog.nav.development',
    links: [
      { labelKey: 'catalog.domains.title', route: '/catalog/domains' },
      { labelKey: 'catalog.skillCategories.title', route: '/catalog/skill-categories' },
      { labelKey: 'catalog.developmentalLevels.title', route: '/catalog/developmental-levels' },
      { labelKey: 'catalog.skills.title', route: '/catalog/skills' },
    ],
  },
  {
    labelKey: 'catalog.nav.measurement',
    links: [
      { labelKey: 'catalog.measurementMethods.title', route: '/catalog/measurement-methods' },
      { labelKey: 'catalog.scales.title', route: '/catalog/evaluation-scales' },
    ],
  },
  {
    labelKey: 'catalog.nav.services',
    links: [
      { labelKey: 'catalog.assessmentTypes.title', route: '/catalog/assessment-types' },
      { labelKey: 'catalog.planTypes.title', route: '/catalog/plan-types' },
      { labelKey: 'catalog.interventionTypes.title', route: '/catalog/intervention-types' },
      { labelKey: 'catalog.strategies.title', route: '/catalog/teaching-strategies' },
      { labelKey: 'catalog.toolCategories.title', route: '/catalog/assistive-tool-categories' },
      { labelKey: 'catalog.tools.title', route: '/catalog/assistive-tools' },
      { labelKey: 'catalog.specializations.title', route: '/catalog/specializations' },
    ],
  },
  {
    labelKey: 'catalog.nav.branch',
    links: [
      {
        labelKey: 'catalog.branchServices.title',
        route: '/catalog/branch-services',
        anyOf: [P.branchServicesView],
      },
    ],
  },
  {
    links: [
      { labelKey: 'definitions.history.title', route: '/catalog/history', anyOf: [AUDIT_VIEW] },
    ],
  },
];

const CONFIGS = [
  C.MEDICAL_CATEGORIES,
  C.MEDICAL_DIAGNOSES,
  C.SUPPORT_LEVELS,
  C.DOMAINS,
  C.SKILL_CATEGORIES,
  C.DEVELOPMENTAL_LEVELS,
  C.SKILLS,
  C.MEASUREMENT_METHODS,
  C.EVALUATION_SCALES,
  C.ASSESSMENT_TYPES,
  C.PLAN_TYPES,
  C.INTERVENTION_TYPES,
  C.TEACHING_STRATEGIES,
  C.ASSISTIVE_TOOL_CATEGORIES,
  C.ASSISTIVE_TOOLS,
  C.SPECIALIZATIONS,
];

/** The URL segment of a config's screens: its API segment. */
const segment = (type: string) =>
  ({
    'catalog.medical_category': 'medical-categories',
    'catalog.medical_diagnosis': 'medical-diagnoses',
    'catalog.support_level': 'support-levels',
    'catalog.specialization': 'specializations',
    'catalog.domain': 'domains',
    'catalog.skill_category': 'skill-categories',
    'catalog.developmental_level': 'developmental-levels',
    'catalog.evaluation_scale': 'evaluation-scales',
    'catalog.measurement_method': 'measurement-methods',
    'catalog.skill': 'skills',
    'catalog.assessment_type': 'assessment-types',
    'catalog.plan_type': 'plan-types',
    'catalog.intervention_type': 'intervention-types',
    'catalog.teaching_strategy': 'teaching-strategies',
    'catalog.assistive_tool_category': 'assistive-tool-categories',
    'catalog.assistive_tool': 'assistive-tools',
  })[type]!;

/** Lazy entry point of the Catalog module. Loaded by app.routes.ts only. Every page checks its permission. */
export const catalogRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('catalog')],
    canMatch: [permissionGuard(P.view)],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'catalog.title' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: loadDefinitionOverview,
        data: {
          configs: CONFIGS,
          titleKey: 'catalog.title',
          subtitleKey: 'catalog.subtitle',
          extraLinks: [
            {
              labelKey: 'catalog.branchServices.title',
              textKey: 'catalog.branchServices.subtitle',
              route: '/catalog/branch-services',
              icon: 'storefront',
              anyOf: [P.branchServicesView],
            },
          ],
        },
      },
      ...CONFIGS.map((config) => ({
        path: segment(config.type),
        children: definitionRoutes(config),
      })),
      {
        path: 'branch-services',
        canMatch: [permissionGuard(P.branchServicesView)],
        loadComponent: () =>
          import('./feature-branch-services/branch-services-page').then(
            (c) => c.BranchServicesPage,
          ),
      },
      {
        path: 'history',
        canMatch: [permissionGuard(AUDIT_VIEW)],
        loadComponent: loadModuleHistory,
        data: { module: 'catalog' },
      },
    ],
  },
];
