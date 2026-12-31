import { SP } from '../data-access/permissions';
import { openPart } from '../testing';
import { FilePreviousSchools } from './file-tabs';

const student = (average: number) => ({
  id: 's1',
  previousSchools: [{ id: 'p1', schoolName: 'مدرسة النور', year: '1445', average }],
});

describe('the previous schools of a student', () => {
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
      const button = () => el.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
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
});
