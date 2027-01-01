import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, DEFINITION_TYPES } from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { RecordNames, joinNames } from '@shared';
import { EDUCATION_DEFINITION_TYPES } from '../education.types';
import { educationReferences } from './history-references';

describe('the names in the history of Education', () => {
  /** Asks for the names of a column. The map is filled once the API has answered. */
  function ask(column: string, ids: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '' } },
        {
          provide: DEFINITION_TYPES,
          multi: true,
          useValue: [...CATALOG_DEFINITION_TYPES, ...EDUCATION_DEFINITION_TYPES],
        },
      ],
    });
    const answer: { names?: RecordNames; failed?: boolean } = {};
    const source = TestBed.runInInjectionContext(educationReferences)[column];
    source(ids).subscribe({
      next: (names) => (answer.names = names),
      error: () => (answer.failed = true),
    });
    return { answer, http: TestBed.inject(HttpTestingController) };
  }

  it('asks for groups by their ids, a hundred at a time, and does not call a missing one gone', () => {
    const ids = Array.from({ length: 201 }, (_, n) => `g${n}`);
    const { answer, http } = ask('GroupId', ids);
    const requests = http.match((r) => r.url === '/v1/education/groups/names');
    expect(requests.map((r) => r.request.params.getAll('ids')!.length)).toEqual([100, 100, 1]);
    requests[0].flush([{ id: 'g0', nameAr: 'أ', nameEn: 'A' }]);
    requests[1].flush([]);
    requests[2].flush([{ id: 'g200', nameAr: 'ب', nameEn: 'B' }]);
    expect(answer.names!.size).toBe(2);
    expect(answer.names!.get('g200')).toMatchObject({ nameEn: 'B' });
  });

  it('asks for the grade subjects of every program, and names the program of one that has it', () => {
    const { answer, http } = ask('GradeSubjectId', ['of-all', 'of-one', 'gone', 'nameless']);
    const link = (id: string, programId: string | null, subjectId = 'math') => ({
      id,
      gradeId: 'first',
      subjectId,
      programId,
    });
    http
      .expectOne('/v1/education/grade-subjects?allPrograms=true')
      .flush([link('of-all', null), link('of-one', 'eip'), link('nameless', null, 'hidden')]);
    http
      .expectOne('/v1/education/definitions/lookup?ids=math,first,eip,hidden')
      .flush(
        ['math', 'first', 'eip'].map((id) => ({ id, nameAr: `${id} ar`, nameEn: `${id} en` })),
      );
    const names = (...ids: string[]) => ({
      nameAr: joinNames(
        ids.map((id) => `${id} ar`),
        ' · ',
      ),
      nameEn: joinNames(
        ids.map((id) => `${id} en`),
        ' · ',
      ),
    });
    expect([...answer.names!]).toEqual([
      ['of-all', names('math', 'first')],
      ['of-one', names('math', 'first', 'eip')],
      ['gone', null],
    ]);
  });

  it('asks nothing more when every grade subject is gone', () => {
    const { answer, http } = ask('GradeSubjectId', ['gone']);
    http.expectOne('/v1/education/grade-subjects?allPrograms=true').flush([]);
    http.verify();
    expect([...answer.names!]).toEqual([['gone', null]]);
  });

  it('calls only a user gone whom the API calls gone', () => {
    const { answer, http } = ask('UserId', ['u1', 'u2', 'u3']);
    http.expectOne('/v1/identity/users/names?ids=u1&ids=u2&ids=u3').flush({
      names: [{ id: 'u1', fullName: 'هند', fullNameEn: null }],
      gone: ['u2'],
    });
    expect([...answer.names!]).toEqual([
      ['u1', { nameAr: 'هند', nameEn: 'هند' }],
      ['u2', null],
    ]);
  });
});
