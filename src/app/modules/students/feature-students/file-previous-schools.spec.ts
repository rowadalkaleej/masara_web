import { SP } from '../data-access/permissions';
import { UNAVAILABLE, openPart, tryToCloseAndSettle } from '../testing';
import { FilePreviousSchools } from './file-tabs';

const student = (average: number) => ({
  id: 's1',
  previousSchools: [{ id: 'p1', schoolName: 'مدرسة النور', year: '1445', average }],
});

describe('the previous schools of a student', () => {
  it('are named in the buttons for them', async () => {
    const { el } = await openPart(FilePreviousSchools, [SP.studentsManage], () => ({
      student: student(80),
      loading: false,
    }));
    const names = [...el.querySelectorAll('td button')].map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([
      'students.previousSchools.edit · مدرسة النور',
      'common.remove · مدرسة النور',
    ]);
  });

  it.each([
    ['students.previousSchools.edit', 'app-previous-school-dialog'],
    ['common.remove', 'app-confirm-dialog'],
  ])(
    'opens nothing by %s while the file is read again, and then what is stored by then',
    async (name, dialog) => {
      const { el, settle, show } = await openPart(FilePreviousSchools, [SP.studentsManage], () => ({
        student: student(80),
        loading: false,
      }));
      const button = () => el.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
      const pressed = button();
      pressed.focus();
      await show({ loading: true });
      pressed.click();
      await settle();
      expect(document.querySelector(dialog)).toBeNull();
      expect(pressed.getAttribute('aria-disabled')).toBe('true');

      await show({ student: student(90), loading: false });
      expect(button()).toBe(pressed);
      expect(document.activeElement).toBe(pressed);
      pressed.click();
      await settle();
      expect(document.querySelector(dialog)).not.toBeNull();
    },
  );

  it.each([
    ['students.previousSchools.edit', 'students.previousSchools.edit · مدرسة النور'],
    ['students.previousSchools.add', 'students.previousSchools.add'],
  ])('has a dialog for %s with the title "%s"', async (name, title) => {
    const { el, settle } = await openPart(FilePreviousSchools, [SP.studentsManage], () => ({
      student: student(80),
      loading: false,
    }));
    [...el.querySelectorAll('button')]
      .find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes(name))!
      .click();
    await settle();
    const shown = document.querySelector('app-previous-school-dialog [mat-dialog-title]')!;
    expect(shown.textContent.replace(/\s+/g, ' ').trim()).toBe(title);
  });

  it('keeps the dialog of one open while it is saved, and lets it go when that failed', async () => {
    const { el, http, settle } = await openPart(FilePreviousSchools, [SP.studentsManage], () => ({
      student: student(80),
      loading: false,
    }));
    el.querySelector<HTMLElement>('button[aria-label^="students.previousSchools.edit"]')!.click();
    await settle();
    const dialog = () => document.querySelector('app-previous-school-dialog');
    dialog()!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    await tryToCloseAndSettle();
    expect(dialog()).not.toBeNull();

    http.expectOne((r) => r.method !== 'GET').flush(null, UNAVAILABLE);
    await settle();
    await tryToCloseAndSettle();
    expect(dialog()).toBeNull();
  });

  it.each([
    [0, 'the button to remove the next one', 'common.remove'],
    [1, '"Add" after the last one', 'students.previousSchools.add'],
  ])('gives the focus of a removed one (%i) to %s', async (index, _, name) => {
    const school = (id: string) => ({ ...student(80).previousSchools[0], id });
    const all = [school('p1'), school('p2')];
    const { el, http, settle, show } = await openPart(
      FilePreviousSchools,
      [SP.studentsManage],
      () => ({ student: { id: 's1', previousSchools: all }, loading: false }),
    );
    const removed = el.querySelectorAll<HTMLButtonElement>('button[aria-label^="common.remove"]')[
      index
    ];
    removed.focus();
    removed.click();
    await settle();
    document
      .querySelector<HTMLButtonElement>('app-confirm-dialog button[matButton="filled"]')!
      .click();
    await vi.waitFor(() => expect(document.querySelector('app-confirm-dialog')).toBeNull());
    await settle();
    http.expectOne((r) => r.method === 'DELETE').flush(null);
    await show({ loading: true });
    expect(document.activeElement).toBe(removed);

    await show({
      student: { id: 's1', previousSchools: all.filter((_, i) => i !== index) },
      loading: false,
    });
    const focused = document.activeElement!;
    expect(el.contains(focused)).toBe(true);
    expect(focused.getAttribute('aria-label') ?? focused.textContent).toContain(name);
  });
});
