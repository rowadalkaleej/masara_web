import { inject } from '@angular/core';
import { Loaded } from '@shared';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, openPart, tryToCloseAndSettle, typeIn } from '../testing';
import { FileGrades } from './file-tabs';

/** A year whose result was saved so many times, with the conduct mark that was saved last. */
const year = (version: number, conductMark: number | null = null, status = 'Draft') => ({
  ...{ academicYearId: 'y1', enrolmentId: 'e1', branchId: 'ruh', gradeId: 'gr1' },
  ...{ gradeNameAr: 'صف', gradeNameEn: 'Grade', terms: [], subjects: [] },
  calculated: {
    ...{ totalWeighted: 87.5, average: 87.5, gpa: null, generalGrade: null },
    ...{ allPassed: true, complete: true },
  },
  result: { id: 'yr1', status, publishedAt: null, conductMark, version },
});

describe('the grades of a student', () => {
  it('says that they could not be read, never that there are none, and tries again', async () => {
    const { el, http, settle } = await openPart(FileGrades, [], () => {
      const api = inject(StudentsApi);
      return { studentId: 's1', results: Loaded.now(() => api.results('s1')) };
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
      return { studentId: 's1', results: Loaded.now(() => api.results('s1')) };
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

  describe('in the dialog of the result of a year', () => {
    const RESULT = '/api/v1/students/enrolments/e1/year-result';
    const CHANGED = 'definitions.errors.concurrency_conflict';

    async function openDialog(stored: ReturnType<typeof year>) {
      const { el, http, settle } = await openPart(FileGrades, [SP.resultsApprove], () => {
        const api = inject(StudentsApi);
        return { studentId: 's1', results: Loaded.now(() => api.results('s1')) };
      });
      http.expectOne('/api/v1/students/s1/results').flush([stored]);
      await settle();
      const press = async (within: Element, name: string) => {
        [...within.querySelectorAll('button')].find((b) => b.textContent.includes(name))!.click();
        await settle();
      };
      await press(el, 'students.results.yearResult');
      const dialog = document.querySelector('app-year-result-dialog')!;
      return {
        ...{ dialog, http, settle },
        press: (name: string) => press(dialog, name),
        alert: () => dialog.querySelector('[role=alert]')?.textContent.trim(),
        conduct: () => dialog.querySelector<HTMLInputElement>('#yr-conduct')!.value,
        /** The one request to this address, with the version that it was made from. */
        sent: (action = '') => {
          const request = http.expectOne(`${RESULT}${action}`);
          return { request, version: request.request.headers.get('If-Match') };
        },
        submit: async () => {
          dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
          await settle();
        },
      };
    }

    it('each step has the version that the last one gave back', async () => {
      const { press, sent, settle, submit } = await openDialog(year(1, 80));
      await press('students.scores.approve');
      const approval = sent('/approve');
      expect(approval.version).toBe('"1"');
      approval.request.flush(year(5, 80, 'Approved').result);
      await settle();
      await press('students.scores.publish');
      const publishing = sent('/publish');
      expect(publishing.version).toBe('"5"');
      publishing.request.flush({ ...year(6, 80, 'Approved').result, publishedAt: '2026-05-01' });
      await settle();
      await submit();
      expect(sent().version).toBe('"6"');
    });

    it.each([
      ['Draft', 'students.scores.approve', '/approve'],
      ['Approved', 'students.scores.publish', '/publish'],
      ['Draft', 'common.save', ''],
    ])(
      'when somebody changed it meanwhile, %s, "%s" shows what they saved, and says so',
      async (status, name, action) => {
        const { press, submit, sent, http, settle, alert, conduct } = await openDialog(
          year(1, 80, status),
        );
        await (action ? press(name) : submit());
        sent(action).request.flush(
          { code: 'common.concurrency_conflict' },
          { status: 409, statusText: 'Conflict' },
        );
        await settle();
        http
          .expectOne('/api/v1/students/s1/results?academicYearId=y1')
          .flush([year(2, 55, status)]);
        await settle();
        expect(alert()).toBe(CHANGED);
        expect(conduct()).toBe('55');

        await submit();
        const saved = sent();
        expect(saved.version).toBe('"2"');
        expect(saved.request.request.body.conductMark).toBe(55);
      },
    );

    it('says that somebody changed it also when what they saved cannot be read, and overwrites nothing', async () => {
      const { press, submit, sent, http, settle, alert, conduct } = await openDialog(year(1, 80));
      await press('students.scores.approve');
      sent('/approve').request.flush(
        { code: 'common.concurrency_conflict' },
        { status: 409, statusText: 'Conflict' },
      );
      await settle();
      http.expectOne('/api/v1/students/s1/results?academicYearId=y1').flush(null, UNAVAILABLE);
      await settle();
      expect(alert()).toBe('errors.concurrencyConflict');
      expect(conduct()).toBe('80');
      await submit();
      expect(sent().version).toBe('"1"');
    });

    it('shows what was approved, not what was typed and never saved', async () => {
      const { press, submit, sent, settle, conduct } = await openDialog(year(1, 80));
      await typeIn('yr-conduct', '95');
      await press('students.scores.approve');
      sent('/approve').request.flush(year(2, 80, 'Approved').result);
      await settle();
      expect(conduct()).toBe('80');
      await submit();
      expect(sent().request.request.body.conductMark).toBe(80);
    });

    it('stays open while it is saved, and can be closed after that', async () => {
      const { submit, sent, settle } = await openDialog(year(1, 80));
      const open = () => document.querySelector('app-year-result-dialog') !== null;
      await submit();
      await tryToCloseAndSettle();
      expect(open()).toBe(true);
      sent().request.flush(year(2, 80).result);
      await settle();
      await tryToCloseAndSettle();
      await vi.waitFor(() => expect(open()).toBe(false));
    });
  });
});
