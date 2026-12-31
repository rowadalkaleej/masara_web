import { Provider } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { DEFINITION_TYPES } from '@core';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { expectFocusOn } from '@shared/testing';
import { Subject } from 'rxjs';
import { SP } from '../data-access/permissions';
import { UNAVAILABLE, openPart } from '../testing';
import { FileEnrolment } from './file-tabs';

describe('the enrolments of a student', () => {
  async function open(more: Provider[] = []) {
    const part = await openPart(
      FileEnrolment,
      [SP.enrolmentsManage, SP.transfer],
      () => ({ student: { id: 's1' }, loading: false }),
      [{ provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES }, ...more],
    );
    return { ...part, enrolments: () => part.http.expectOne('/api/v1/students/s1/enrolments') };
  }

  it('says that they load, and says "none" and offers to enrol only once it is known', async () => {
    const { el, enrolments, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    enrolments().flush([]);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.enrolment.none');
    expect(el.textContent).toContain('students.enrolment.actions.enrol');
  });

  it('says that they could not be read, offers nothing, and tries again', async () => {
    const { el, enrolments, settle } = await open();
    enrolments().flush(null, UNAVAILABLE);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    enrolments().flush([]);
    await settle();
    expect(el.textContent).toContain('students.enrolment.none');
  });

  it.each([
    { statuses: ['Completed'], offered: ['enrol'] },
    { statuses: ['Enrolled', 'Completed'], offered: ['move', 'withdraw', 'transfer'] },
  ])('offers $offered for $statuses', async ({ statuses, offered }) => {
    const { el, enrolments, settle } = await open();
    enrolments().flush(statuses.map((status, i) => ({ id: `e${i}`, status })));
    await settle();
    const buttons = [...el.querySelectorAll('button')];
    expect(buttons.map((b) => /actions\.(\w+)/.exec(b.textContent)?.[1])).toEqual(offered);
  });

  it.each([
    ['move', 'Enrolled'],
    ['withdraw', 'Enrolled'],
    ['transfer', 'Enrolled'],
    ['enrol', 'Completed'],
  ])(
    'opens nothing by "%s" while the file or the enrolments are read again',
    async (action, status) => {
      const { el, enrolments, settle, show } = await open();
      const answer = async () => {
        enrolments().flush([{ id: 'e1', status }]);
        await settle();
      };
      await answer();
      const button = [...el.querySelectorAll('button')].find((b) =>
        b.textContent.includes(`students.enrolment.actions.${action}`),
      )!;
      const dialog = () => document.querySelector('app-enrolment-dialog');
      const expectWaiting = async () => {
        expect(button.isConnected).toBe(true);
        expect(document.activeElement).toBe(button);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        button.click();
        await settle();
        expect(dialog()).toBeNull();
      };
      button.focus();
      await show({ loading: true });
      await expectWaiting();
      await show({ loading: false, student: { id: 's1' } });
      await expectWaiting();

      await answer();
      expect(document.activeElement).toBe(button);
      expect(button.getAttribute('aria-disabled')).toBeNull();
      button.click();
      await settle();
      expect(dialog()).not.toBeNull();
    },
  );

  it('gives the focus after "Enrol" to "Move" of the new enrolment', async () => {
    const saved = new Subject<object>();
    const { el, enrolments, settle } = await open([
      { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => saved }) } },
    ]);
    enrolments().flush([]);
    await settle();
    const enrol = el.querySelector('button')!;
    enrol.focus();
    enrol.click();
    saved.next({ id: 'e1' });
    await settle();
    enrolments().flush([{ id: 'e1', status: 'Enrolled' }]);
    await settle();
    expect(enrol.isConnected).toBe(false);
    expectFocusOn('students.enrolment.actions.move');
  });

  it.each([
    ['move', 'Completed', 'move'],
    ['withdraw', 'Withdrawn', 'enrol'],
    ['transfer', 'Completed', 'transfer'],
  ])('gives the focus after "%s" to what can be done next', async (action, status, next) => {
    const saved = new Subject<object>();
    const { el, enrolments, settle } = await open([
      { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => saved }) } },
    ]);
    enrolments().flush([{ id: 'e1', status: 'Enrolled' }]);
    await settle();
    const button = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes(`students.enrolment.actions.${action}`),
    )!;
    button.focus();
    button.click();
    saved.next({ id: 'e2' });
    await settle();
    const left = { id: 'e1', status };
    enrolments().flush(next === 'enrol' ? [left] : [{ id: 'e2', status: 'Enrolled' }, left]);
    await settle();
    expect(button.isConnected).toBe(false);
    expectFocusOn(`students.enrolment.actions.${next}`);
  });
});
