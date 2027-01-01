import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard, titleOf } from '@core';
import {
  AuditReferences,
  definitionRoutes,
  loadModuleHistory,
  namesOfAnyType,
  namesOfBranches,
  unsavedChangesGuard,
} from '@shared';
import * as C from './configs/catalog-configs';
import { P } from './data-access/permissions';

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
    ...moduleTexts('catalog'),
    canMatch: [permissionGuard(P.view)],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'catalog.title',
        loadComponent: () => import('./feature-start/catalog-start').then((c) => c.CatalogStart),
      },
      // Before the screens of the checklists, where "load" would be read as an id.
      ...[
        { path: 'checklists/load', title: 'catalog.checklists.load.title' },
        { path: 'checklists/:id/load', title: 'catalog.checklists.load.titleVersion' },
      ].map((page) => ({
        ...page,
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
        title: titleOf('catalog.checklists.versionLabel', 'catalog.checklists.singular'),
        loadComponent: () =>
          import('./feature-checklists/checklist-version-page').then((c) => c.ChecklistVersionPage),
      },
      {
        path: 'rating-meanings',
        canDeactivate: [unsavedChangesGuard],
        title: 'catalog.ratingMeanings.title',
        loadComponent: () =>
          import('./feature-rating-meanings/rating-meanings-page').then(
            (c) => c.RatingMeaningsPage,
          ),
      },
      // One page has them all: where the history links to a single meaning.
      { path: 'rating-meanings/:id', redirectTo: 'rating-meanings' },
      {
        path: 'standard-set',
        title: 'catalog.standardSet.title',
        loadComponent: () =>
          import('./feature-standard-set/standard-set-page').then((c) => c.StandardSetPage),
      },
      {
        path: 'gaps',
        title: 'catalog.gaps.title',
        loadComponent: () =>
          import('./feature-catalog-gaps/catalog-gaps-page').then((c) => c.CatalogGapsPage),
      },
      {
        path: 'own-text',
        canMatch: [permissionGuard(P.specialEducationManage)],
        canDeactivate: [unsavedChangesGuard],
        title: 'catalog.ownText.title',
        loadComponent: () => import('./feature-own-text/own-text-page').then((c) => c.OwnTextPage),
      },
      {
        path: 'branch-services',
        canMatch: [permissionGuard(P.branchServicesView)],
        canDeactivate: [unsavedChangesGuard],
        title: 'catalog.branchServices.title',
        loadComponent: () =>
          import('./feature-branch-services/branch-services-page').then(
            (c) => c.BranchServicesPage,
          ),
      },
      {
        path: 'history',
        canMatch: [permissionGuard(P.auditView)],
        title: 'definitions.history.title',
        loadComponent: loadModuleHistory,
        data: {
          module: 'catalog',
          configs: [...CONFIGS, C.RATING_MEANINGS],
          sharedLookup: true,
          references: (): AuditReferences => {
            const entry = namesOfAnyType('catalog');
            return {
              BranchId: namesOfBranches(),
              DefinitionId: entry,
              SkillItemId: entry,
              ObjectiveId: entry,
            };
          },
        },
      },
    ],
  },
];
