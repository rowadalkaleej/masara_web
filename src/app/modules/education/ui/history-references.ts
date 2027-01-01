import { inject } from '@angular/core';
import {
  AuditReferences,
  NameSource,
  RecordName,
  RecordNames,
  namesByIds,
  namesOfAnyType,
  namesOfBranches,
  namesOfList,
  namesOfType,
  namesOfUsers,
  joinNames,
} from '@shared';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { EducationApi } from '../data-access/education.api';

/** Where the names in the history of Education's records come from. Call in an injection context. */
export function educationReferences(): AuditReferences {
  const api = inject(EducationApi);
  const term = namesOfList(() =>
    api.years(true).pipe(
      switchMap((years) => (years.length ? forkJoin(years.map((y) => api.year(y.id))) : of([]))),
      map((years) =>
        years.flatMap((year) =>
          year.terms.map(({ id, nameAr, nameEn }) => ({
            id,
            nameAr: joinNames([nameAr, year.nameAr], ' · '),
            nameEn: joinNames([nameEn, year.nameEn], ' · '),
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
    GroupId: namesByIds((ids) => api.groupNames(ids), { leavesOutHidden: true }),
    GradeSubjectId: gradeSubjectNames(api),
  };
}

/** A grade subject is called by its subject and its grade, and by its program when it holds for that one only. */
function gradeSubjectNames(api: EducationApi): NameSource {
  const definitionNames = namesOfAnyType('education');
  return (ids) =>
    api.allGradeSubjects().pipe(
      switchMap((all) => {
        const parts = new Map(
          all
            .filter((one) => ids.includes(one.id))
            .map(({ id, subjectId, gradeId, programId }) => [
              id,
              [subjectId, gradeId, ...(programId ? [programId] : [])],
            ]),
        );
        const wanted = [...new Set([...parts.values()].flat())];
        const none: RecordNames = new Map();
        return (wanted.length ? definitionNames(wanted) : of(none)).pipe(
          map((names) => {
            const found = new Map<string, RecordName | null>();
            for (const id of ids) {
              const its = parts.get(id)?.map((part) => names.get(part));
              if (!its) found.set(id, null);
              else if (its.every((name) => !!name && 'nameAr' in name)) {
                found.set(id, {
                  nameAr: joinNames(
                    its.map((name) => name.nameAr),
                    ' · ',
                  ),
                  nameEn: joinNames(
                    its.map((name) => name.nameEn),
                    ' · ',
                  ),
                });
              }
            }
            return found;
          }),
        );
      }),
    );
}
