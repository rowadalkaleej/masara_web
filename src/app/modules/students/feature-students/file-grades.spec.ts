import { inject } from '@angular/core';
import { Loaded } from '@shared';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, openPart } from '../testing';
import { FileGrades } from './file-tabs';

describe('the grades of a student', () => {
  it('says that they could not be read, never that there are none, and tries again', async () => {
    const { el, http, settle } = await openPart(FileGrades, [], () => {
      const api = inject(StudentsApi);
      return { results: Loaded.now(() => api.results('s1')) };
    });
    const results = () => http.expectOne('/api/v1/students/s1/results');
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    results().flush(null, UNAVAILABLE);
    await settle();
    expect(el.textContent).not.toContain('students.results.none');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    results().flush([]);
    await settle();
    expect(el.textContent).toContain('students.results.none');
  });
});
