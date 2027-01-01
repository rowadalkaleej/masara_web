import { Routes } from '@angular/router';
import { anyPermissionGuard, linkedBranchGuard, moduleTexts, permissionGuard } from '@core';
import {
  definitionRoutes,
  loadDefinitionOverview,
  loadModuleHistory,
  loadModuleLayout,
} from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { EDUCATION_CONFIGS } from './configs/education-configs';
import { P, SCHEDULING_PERMISSIONS } from './data-access/permissions';
import { educationReferences } from './ui/history-references';

const AUDIT_VIEW = 'audit.view';

const NAV: ModuleNavGroup[] = [
  { links: [{ labelKey: 'education.nav.overview', route: '/education', exact: true }] },
  {
    labelKey: 'education.nav.calendar',
    links: [
      {
        labelKey: 'education.years.title',
        route: '/education/academic-years',
        anyOf: [P.calendarView],
      },
    ],
  },
  {
    labelKey: 'education.nav.structure',
    links: [
      { labelKey: 'education.stages.title', route: '/education/stages' },
      { labelKey: 'education.grades.title', route: '/education/grades' },
      { labelKey: 'education.subjects.title', route: '/education/subjects' },
      { labelKey: 'education.gradeSubjects.title', route: '/education/grade-subjects' },
      { labelKey: 'education.programs.title', route: '/education/programs' },
    ],
  },
  {
    labelKey: 'education.nav.branch',
    links: [
      { labelKey: 'education.groups.title', route: '/education/groups', anyOf: [P.groupsView] },
      {
        labelKey: 'education.scheduling.title',
        route: '/education/scheduling-settings',
        anyOf: SCHEDULING_PERMISSIONS,
      },
    ],
  },
  {
    labelKey: 'education.nav.teaching',
    links: [
      {
        labelKey: 'education.myTeaching.title',
        route: '/education/my-teaching',
        anyOf: [P.assignmentsViewAssigned],
      },
      {
        labelKey: 'education.teachers.title',
        route: '/education/teachers',
        anyOf: [P.teachersView],
      },
      {
        labelKey: 'education.specialists.title',
        route: '/education/specialists',
        anyOf: [P.teachersView],
      },
      {
        labelKey: 'education.assignments.title',
        route: '/education/assignments',
        anyOf: [P.assignmentsView],
      },
    ],
  },
  {
    links: [
      {
        labelKey: 'definitions.history.title',
        route: '/education/history',
        organizationWide: [AUDIT_VIEW],
      },
    ],
  },
];

const segment = (type: string) =>
  ({
    'education.stage': 'stages',
    'education.grade': 'grades',
    'education.subject': 'subjects',
    'education.program': 'programs',
  })[type]!;

/** List, new, :id/edit and :id routes for a branch-scoped entity, all behind one view permission. `texts` has their titles. */
function branchRoutes(
  view: string,
  manage: string,
  load: () => Promise<Record<string, unknown>>,
  names: [string, string, string],
  texts: string,
): Routes {
  const [list, form, details] = names;
  const pick = (name: string) => () => load().then((m) => m[name] as never);
  return [
    {
      path: '',
      pathMatch: 'full',
      title: `${texts}.title`,
      canMatch: [permissionGuard(view)],
      loadComponent: pick(list),
    },
    {
      path: 'new',
      title: `${texts}.new`,
      canMatch: [permissionGuard(manage)],
      loadComponent: pick(form),
    },
    {
      path: ':id/edit',
      title: `${texts}.edit`,
      canMatch: [permissionGuard(manage)],
      loadComponent: pick(form),
    },
    {
      path: ':id',
      title: `${texts}.singular`,
      canMatch: [permissionGuard(view)],
      loadComponent: pick(details),
    },
  ];
}

/** Lazy entry point of the Education module. Loaded by app.routes.ts only. Every page checks its permission. */
export const educationRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('education'),
    canMatch: [permissionGuard(P.structureView)],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'education.title' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'education.title',
        loadComponent: loadDefinitionOverview,
        data: {
          configs: EDUCATION_CONFIGS,
          titleKey: 'education.title',
          subtitleKey: 'education.subtitle',
          extraLinks: [
            {
              labelKey: 'education.years.title',
              textKey: 'education.years.subtitle',
              route: '/education/academic-years',
              icon: 'calendar_month',
              anyOf: [P.calendarView],
            },
            {
              labelKey: 'education.gradeSubjects.title',
              textKey: 'education.gradeSubjects.subtitle',
              route: '/education/grade-subjects',
              icon: 'grid_on',
            },
            {
              labelKey: 'education.groups.title',
              textKey: 'education.groups.subtitle',
              route: '/education/groups',
              icon: 'groups',
              anyOf: [P.groupsView],
            },
            {
              labelKey: 'education.scheduling.title',
              textKey: 'education.scheduling.subtitle',
              route: '/education/scheduling-settings',
              icon: 'event_busy',
              anyOf: SCHEDULING_PERMISSIONS,
            },
            {
              labelKey: 'education.myTeaching.title',
              textKey: 'education.myTeaching.subtitle',
              route: '/education/my-teaching',
              icon: 'co_present',
              anyOf: [P.assignmentsViewAssigned],
            },
            {
              labelKey: 'education.teachers.title',
              textKey: 'education.teachers.subtitle',
              route: '/education/teachers',
              icon: 'badge',
              anyOf: [P.teachersView],
            },
            {
              labelKey: 'education.specialists.title',
              textKey: 'education.specialists.subtitle',
              route: '/education/specialists',
              icon: 'psychology',
              anyOf: [P.teachersView],
            },
            {
              labelKey: 'education.assignments.title',
              textKey: 'education.assignments.subtitle',
              route: '/education/assignments',
              icon: 'assignment_ind',
              anyOf: [P.assignmentsView],
            },
          ],
        },
      },
      ...EDUCATION_CONFIGS.map((config) => ({
        path: segment(config.type),
        children: definitionRoutes(config),
      })),
      {
        path: 'academic-years',
        canMatch: [permissionGuard(P.calendarView)],
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'education.years.title',
            loadComponent: () =>
              import('./feature-calendar/academic-years').then((c) => c.AcademicYears),
          },
          {
            path: ':id',
            title: 'education.years.singular',
            loadComponent: () =>
              import('./feature-calendar/academic-years').then((c) => c.AcademicYearDetailsPage),
          },
        ],
      },
      {
        path: 'grade-subjects',
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'education.gradeSubjects.title',
            loadComponent: () =>
              import('./feature-structure/grade-subject-matrix').then((c) => c.GradeSubjectMatrix),
          },
          {
            path: ':id/scale',
            title: 'education.scale.title',
            loadComponent: () =>
              import('./feature-structure/subject-scale').then((c) => c.SubjectScalePage),
          },
        ],
      },
      {
        path: 'groups',
        children: branchRoutes(
          P.groupsView,
          P.groupsManage,
          () => import('./feature-groups/groups'),
          ['GroupsList', 'GroupForm', 'GroupDetailsPage'],
          'education.groups',
        ),
      },
      {
        path: 'scheduling-settings',
        canMatch: [anyPermissionGuard(...SCHEDULING_PERMISSIONS)],
        title: 'education.scheduling.title',
        loadComponent: () =>
          import('./feature-scheduling/scheduling-settings').then((c) => c.SchedulingSettings),
      },
      {
        path: 'teachers',
        children: [
          {
            path: '',
            pathMatch: 'full',
            canMatch: [permissionGuard(P.teachersView)],
            title: 'education.teachers.title',
            loadComponent: () => import('./feature-teachers/teachers').then((c) => c.TeachersList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.teachersManage)],
            title: 'education.teachers.new',
            loadComponent: () => import('./feature-teachers/teachers').then((c) => c.TeacherForm),
          },
          {
            path: ':id',
            canMatch: [permissionGuard(P.teachersView)],
            title: 'education.teachers.singular',
            loadComponent: () =>
              import('./feature-teachers/teachers').then((c) => c.TeacherDetailsPage),
          },
        ],
      },
      {
        path: 'specialists',
        canMatch: [permissionGuard(P.teachersView)],
        title: 'education.specialists.title',
        loadComponent: () =>
          import('./feature-teachers/specialists').then((c) => c.SpecialistsList),
      },
      {
        // Opened from the home page, which counts them in every branch of an Academic Coordinator.
        path: 'staff-without-specialization',
        canMatch: [linkedBranchGuard],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(P.teachersView)],
            title: 'education.withoutSpecialization.title',
            loadComponent: () =>
              import('./feature-teachers/staff-without-specialization').then(
                (c) => c.StaffWithoutSpecializationList,
              ),
          },
        ],
      },
      {
        path: 'assignments',
        canMatch: [permissionGuard(P.assignmentsView)],
        title: 'education.assignments.title',
        loadComponent: () =>
          import('./feature-assignments/assignments').then((c) => c.TeachingAssignmentsPage),
      },
      {
        path: 'my-teaching',
        canMatch: [permissionGuard(P.assignmentsViewAssigned)],
        title: 'education.myTeaching.title',
        loadComponent: () =>
          import('./feature-assignments/my-teaching').then((c) => c.MyTeachingPage),
      },
      {
        path: 'history',
        canMatch: [permissionGuard(AUDIT_VIEW)],
        title: 'definitions.history.title',
        loadComponent: loadModuleHistory,
        data: {
          module: 'education',
          configs: EDUCATION_CONFIGS,
          references: educationReferences,
        },
      },
    ],
  },
];
