import { inject } from '@angular/core';
import { Loaded } from '@shared';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, openPart } from '../testing';
import { FileGrades } from './file-tabs';

/** A year whose result was saved so many times. */
const year = (version: number) => ({
  ...{ academicYearId: 'y1', enrolmentId: 'e1', branchId: 'ruh', gradeId: 'gr1' },
  ...{ gradeNameAr: 'صف', gradeNameEn: 'Grade', terms: [], subjects: [] },
  calculated: {
    ...{ totalWeighted: 87.5, average: 87.5, gpa: null, generalGrade: null },
    ...{ allPassed: true, complete: true },
  },
  result: { id: 'yr1', status: 'Draft', publishedAt: null, version },
});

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

  it('keeps the focus on "Year result" after the dialog, and opens it again only once it is read again', async () => {
    const { el, http, settle } = await openPart(FileGrades, [SP.resultsApprove], () => {
      const api = inject(StudentsApi);
      return { results: Loaded.now(() => api.results('s1')) };
    });
    const results = () => http.expectOne('/api/v1/students/s1/results');
    results().flush([year(1)]);
    await settle();
    const button = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('students.results.yearResult'),
    )!;
    const dialog = () => document.querySelector('app-year-result-dialog');
    button.focus();
    button.click();
    await settle();
    dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());
    await settle();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    await settle();
    expect(dialog()).toBeNull();

    results().flush([year(2)]);
    await settle();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    await settle();
    dialog()!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    const sent = http.expectOne('/api/v1/students/enrolments/e1/year-result');
    expect(sent.request.headers.get('If-Match')).toBe('"2"');
  });

  it('saves in the open dialog with the version that the approval gave back', async () => {
    const { el, http, settle } = await openPart(FileGrades, [SP.resultsApprove], () => {
      const api = inject(StudentsApi);
      return { results: Loaded.now(() => api.results('s1')) };
    });
    http.expectOne('/api/v1/students/s1/results').flush([year(1)]);
    await settle();
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent.includes('students.results.yearResult'))!
      .click();
    await settle();
    const dialog = document.querySelector('app-year-result-dialog')!;
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent.includes('students.scores.approve'))!
      .click();
    const url = '/api/v1/students/enrolments/e1/year-result';
    http.expectOne(`${url}/approve`).flush({ ...year(1).result, status: 'Approved', version: 5 });
    await settle();
    dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(http.expectOne(url).request.headers.get('If-Match')).toBe('"5"');
  });
});
