import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import {
  definitionRoutes,
  loadDefinitionOverview,
  loadModuleHistory,
  loadModuleLayout,
  unsavedChangesGuard,
} from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import * as C from './configs/catalog-configs';
import { P } from './data-access/permissions';

const NAV: ModuleNavGroup[] = [
  { links: [{ labelKey: 'catalog.nav.overview', route: '/catalog', exact: true }] },
  {
    labelKey: 'catalog.nav.specialEducation',
    links: [
      { labelKey: 'catalog.medicalCategories.title', route: '/catalog/medical-categories' },
      { labelKey: 'catalog.medicalDiagnoses.title', route: '/catalog/medical-diagnoses' },
      { labelKey: 'catalog.disciplines.title', route: '/catalog/disciplines' },
      { labelKey: 'catalog.domains.title', route: '/catalog/domains' },
      { labelKey: 'catalog.skillAreas.title', route: '/catalog/skill-areas' },
      { labelKey: 'catalog.skillItems.title', route: '/catalog/skill-items' },
      { labelKey: 'catalog.ratingMeanings.title', route: '/catalog/rating-meanings' },
      { labelKey: 'catalog.standardSet.title', route: '/catalog/standard-set' },
      { labelKey: 'catalog.gaps.title', route: '/catalog/gaps' },
      { labelKey: 'catalog.goals.title', route: '/catalog/goals' },
      { labelKey: 'catalog.objectives.title', route: '/catalog/objectives' },
      { labelKey: 'catalog.services.title', route: '/catalog/services' },
      { labelKey: 'catalog.accommodations.title', route: '/catalog/accommodations' },
      { labelKey: 'catalog.assessmentTools.title', route: '/catalog/tools' },
      { labelKey: 'catalog.sessionForms.title', route: '/catalog/session-forms' },
      { labelKey: 'catalog.ageRanges.title', route: '/catalog/age-ranges' },
      { labelKey: 'catalog.iepTemplates.title', route: '/catalog/iep-templates' },
      { labelKey: 'catalog.checklists.title', route: '/catalog/checklists' },
      {
        labelKey: 'catalog.ownText.title',
        route: '/catalog/own-text',
        anyOf: [P.specialEducationManage],
      },
    ],
  },
  {
    labelKey: 'catalog.nav.support',
    links: [{ labelKey: 'catalog.supportLevels.title', route: '/catalog/support-levels' }],
  },
  {
    labelKey: 'catalog.nav.development',
    links: [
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
      { labelKey: 'definitions.history.title', route: '/catalog/history', anyOf: [P.auditView] },
    ],
  },
];

const CONFIGS = [
  C.MEDICAL_CATEGORIES,
  C.MEDICAL_DIAGNOSES,
  C.DISCIPLINES,
  C.DOMAINS,
  C.SKILL_AREAS,
  C.SKILL_ITEMS,
  C.GOALS,
  C.OBJECTIVES,
  C.SERVICES,
  C.ACCOMMODATIONS,
  C.TOOLS,
  C.SESSION_FORMS,
  C.AGE_RANGES,
  C.IEP_TEMPLATES,
  C.CHECKLISTS,
  C.SUPPORT_LEVELS,
  C.SKILL_CATEGORIES,
  C.DEVELOPMENTAL_LEVELS,
  C.SKILLS,
  C.MEASUREMENT_METHODS,
  C.EVALUATION_SCALES,
  C.ASSESSMENT_TYPES,
  C.PLAN_TYPES,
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
    'catalog.discipline': 'disciplines',
    'catalog.skill_area': 'skill-areas',
    'catalog.skill_item': 'skill-items',
    'catalog.goal': 'goals',
    'catalog.objective': 'objectives',
    'catalog.service': 'services',
    'catalog.accommodation': 'accommodations',
    'catalog.tool': 'tools',
    'catalog.session_form': 'session-forms',
    'catalog.age_range': 'age-ranges',
    'catalog.iep_template': 'iep-templates',
    'catalog.checklist': 'checklists',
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
              labelKey: 'catalog.standardSet.title',
              textKey: 'catalog.standardSet.subtitle',
              route: '/catalog/standard-set',
              icon: 'playlist_add_check',
            },
            {
              labelKey: 'catalog.gaps.title',
              textKey: 'catalog.gaps.subtitle',
              route: '/catalog/gaps',
              icon: 'link_off',
            },
            {
              labelKey: 'catalog.ratingMeanings.title',
              textKey: 'catalog.ratingMeanings.subtitle',
              route: '/catalog/rating-meanings',
              icon: 'format_list_numbered',
            },
            {
              labelKey: 'catalog.ownText.title',
              textKey: 'catalog.ownText.subtitle',
              route: '/catalog/own-text',
              icon: 'rate_review',
              anyOf: [P.specialEducationManage],
            },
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
      // Before the screens of the checklists, where "load" would be read as an id.
      ...['checklists/load', 'checklists/:id/load'].map((path) => ({
        path,
        canMatch: [permissionGuard(P.specialEducationManage)],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./feature-checklists/checklist-load-page').then((c) => c.ChecklistLoadPage),
      })),
      ...CONFIGS.map((config) => ({
        path: segment(config.type),
        children: definitionRoutes(config),
      })),
      {
        path: 'checklists/:id/versions/:number',
        loadComponent: () =>
          import('./feature-checklists/checklist-version-page').then((c) => c.ChecklistVersionPage),
      },
      {
        path: 'rating-meanings',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./feature-rating-meanings/rating-meanings-page').then(
            (c) => c.RatingMeaningsPage,
          ),
      },
      // One page has them all: where the history links to a single meaning.
      { path: 'rating-meanings/:id', redirectTo: 'rating-meanings' },
      {
        path: 'standard-set',
        loadComponent: () =>
          import('./feature-standard-set/standard-set-page').then((c) => c.StandardSetPage),
      },
      {
        path: 'gaps',
        loadComponent: () =>
          import('./feature-catalog-gaps/catalog-gaps-page').then((c) => c.CatalogGapsPage),
      },
      {
        path: 'own-text',
        canMatch: [permissionGuard(P.specialEducationManage)],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./feature-own-text/own-text-page').then((c) => c.OwnTextPage),
      },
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
        canMatch: [permissionGuard(P.auditView)],
        loadComponent: loadModuleHistory,
        data: {
          module: 'catalog',
          configs: [...CONFIGS, C.RATING_MEANINGS],
          sharedLookup: true,
        },
      },
    ],
  },
];
