import { inject } from '@angular/core';
import {
  AuditReferences,
  DefinitionApis,
  namesOfBranches,
  namesOfList,
  namesOfType,
  namesOfUsers,
} from '@shared';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { definitionNames } from './branch-scope';

/** Where the names in the history of Education's records come from. Call in an injection context. */
export function educationReferences(): AuditReferences {
  const api = inject(EducationApi);
  const apis = inject(DefinitionApis);
  const term = namesOfList(() =>
    api.years(true).pipe(
      switchMap((years) => (years.length ? forkJoin(years.map((y) => api.year(y.id))) : of([]))),
      map((years) =>
        years.flatMap((year) =>
          year.terms.map(({ id, nameAr, nameEn }) => ({
            id,
            nameAr: `${nameAr} · ${year.nameAr}`,
            nameEn: `${nameEn} · ${year.nameEn}`,
          })),
        ),
      ),
    ),
  );
  return {
    BranchId: namesOfBranches(),
    UserId: namesOfUsers(),
    AcademicYearId: namesOfList(() => api.years(true)),
    StartTermId: term,
    EndTermId: term,
    ProgramId: namesOfType('education.program'),
    StageId: namesOfType('education.stage'),
    GradeId: namesOfType('education.grade'),
    SubjectId: namesOfType('education.subject'),
    Domains: namesOfType('catalog.domain'),
    SpecializationId: namesOfType('catalog.specialization'),
    // A name is missing here past the first 200 groups, and for a subject that a grade has for one program only.
    GroupId: namesOfList(
      () => api.groups({ page: 1, pageSize: 200 }).pipe(map((page) => page.items)),
      { leavesOutInactive: true },
    ),
    GradeSubjectId: namesOfList(
      () =>
        forkJoin([
          api.gradeSubjects(null),
          definitionNames(apis, 'education.grade'),
          definitionNames(apis, 'education.subject'),
        ]).pipe(
          map(([all, grades, subjects]) =>
            all.flatMap(({ id, gradeId, subjectId }) => {
              const [grade, subject] = [grades.get(gradeId), subjects.get(subjectId)];
              return grade && subject
                ? [
                    {
                      id,
                      nameAr: `${subject.nameAr} · ${grade.nameAr}`,
                      nameEn: `${subject.nameEn} · ${grade.nameEn}`,
                    },
                  ]
                : [];
            }),
          ),
        ),
      { leavesOutInactive: true },
    ),
  };
}
