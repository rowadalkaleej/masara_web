import { inject } from '@angular/core';
import { Loaded } from '@shared';
import { ifAllowed } from '../data-access/answer';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, addNewGuardian, openPart } from '../testing';
import { FileFamily } from './file-tabs';

const khalid = {
  userId: 'g1',
  relation: 'Father',
  hasAccess: true,
  isAlive: true,
  parent: { fullName: 'خالد' },
};
/** As the API gives a guardian to edit, after so many changes of the account. */
const editable = (version: number) => ({
  ...khalid,
  relationOther: null,
  parent: {
    ...{ fullName: 'خالد الحربي', email: 'khalid@parents.test', phone: '+966551234567' },
    ...{ nationalId: '1012345678', isStaff: false, version },
    person: { firstNameAr: 'خالد', familyNameAr: 'الحربي', idType: 'NationalId', address: null },
  },
});
const none = { guardians: [], family: null, siblings: [] };

describe('the family of a student', () => {
  async function open(permissions: string[] = [SP.parentsManage]) {
    const part = await openPart(FileFamily, permissions, () => {
      const api = inject(StudentsApi);
      return { student: { id: 's1' }, relations: Loaded.now(() => ifAllowed(api.relations('s1'))) };
    });
    return {
      ...part,
      guardians: () => part.http.expectOne('/api/v1/students/s1/parents'),
      relations: () => part.http.expectOne('/api/v1/students/s1/relations'),
      card: (title: string) =>
        [...part.el.querySelectorAll('section')].find((s) =>
          s.querySelector('h2')!.textContent.includes(title),
        )!,
    };
  }

  it('says that the guardians load, and offers to add one only once they are known', async () => {
    const { card, guardians, settle } = await open();
    const shown = card('students.tabs.guardians');
    expect(shown.querySelector('app-skeleton')).not.toBeNull();
    expect(shown.textContent).not.toContain('students.guardians.none');
    expect(shown.textContent).not.toContain('students.guardians.add');
    guardians().flush([]);
    await settle();
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).toContain('students.guardians.none');
    expect(shown.textContent).toContain('students.guardians.add');
  });

  it('says that the guardians could not be read, offers nothing on them, and tries again', async () => {
    const { card, guardians, settle } = await open();
    guardians().flush(null, UNAVAILABLE);
    await settle();
    const shown = card('students.tabs.guardians');
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).not.toContain('students.guardians.none');
    expect(shown.textContent).not.toContain('students.guardians.add');
    shown.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    guardians().flush([khalid]);
    await settle();
    expect(shown.textContent).toContain('خالد');
    expect(shown.querySelector('app-load-failed')).toBeNull();
  });

  it('sends the issue and the expiry date of the ID of a guardian who is added', async () => {
    const { card, guardians, http, settle } = await open();
    guardians().flush([khalid]);
    await settle();
    [...card('students.tabs.guardians').querySelectorAll('button')]
      .find((b) => b.textContent.includes('students.guardians.add'))!
      .click();
    await addNewGuardian({ issued: '2021-04-02', expires: '2031-04-01' });
    const sent = http.expectOne({ method: 'POST', url: '/api/v1/students/s1/parents' });
    expect(sent.request.body.parent).toMatchObject({
      nationalId: '1012345678',
      person: { idType: 'NationalId', idIssueDate: '2021-04-02', idExpiryDate: '2031-04-01' },
    });
  });

  describe('after a guardian was saved, while the guardians are read again', () => {
    /** The dialog of a guardian was opened with the keyboard, saved and closed. */
    async function save() {
      const page = await open();
      page.guardians().flush([editable(1)]);
      await page.settle();
      const button = (name: string) =>
        page.el.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
      const dialog = () => document.querySelector('app-guardian-dialog');
      const submit = async () => {
        dialog()!
          .querySelector('form')!
          .dispatchEvent(new Event('submit', { cancelable: true }));
        await page.settle();
        return page.http.expectOne({ method: 'PUT', url: '/api/v1/students/s1/parents/g1' });
      };
      const edit = button('students.guardians.edit');
      edit.focus();
      edit.click();
      await page.settle();
      (await submit()).flush(editable(2));
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await page.settle();
      return { ...page, button, dialog, submit, edit };
    }

    it('"Edit" keeps the focus and opens nothing, and then opens what was saved', async () => {
      const { edit, guardians, dialog, submit, settle } = await save();
      expect(document.activeElement).toBe(edit);
      expect(edit.getAttribute('aria-disabled')).toBe('true');
      edit.click();
      await settle();
      expect(dialog()).toBeNull();

      guardians().flush([editable(2)]);
      await settle();
      expect(document.activeElement).toBe(edit);
      expect(edit.getAttribute('aria-disabled')).toBeNull();
      edit.click();
      await settle();
      expect((await submit()).request.body.parentVersion).toBe(2);
    });

    it('"Remove" asks nothing, and then asks again', async () => {
      const { button, guardians, settle } = await save();
      const remove = button('common.remove');
      const question = () => document.querySelector('app-confirm-dialog');
      remove.focus();
      remove.click();
      await settle();
      expect(question()).toBeNull();
      expect(document.activeElement).toBe(remove);
      expect(remove.getAttribute('aria-disabled')).toBe('true');

      guardians().flush([editable(2)]);
      await settle();
      expect(document.activeElement).toBe(remove);
      remove.click();
      await settle();
      expect(question()).not.toBeNull();
    });
  });

  it('says that the brothers and sisters load, and says "none" only once it is known', async () => {
    const { card, relations, settle } = await open();
    const shown = card('students.tabs.siblings');
    expect(shown.querySelector('app-skeleton')).not.toBeNull();
    expect(shown.textContent).not.toContain('students.siblings.none');
    relations().flush(none);
    await settle();
    expect(shown.querySelector('app-skeleton')).toBeNull();
    expect(shown.textContent).toContain('students.siblings.none');
  });

  it('says that the family could not be read, and tries again', async () => {
    const { el, guardians, relations, settle } = await open();
    guardians().flush([khalid]);
    relations().flush(null, UNAVAILABLE);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    expect(el.textContent).toContain('خالد');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    relations().flush(none);
    await settle();
    expect(el.textContent).toContain('students.siblings.none');
  });

  it.each([403, 404])(
    'shows only the guardians to who may not see the relations: %i',
    async (status) => {
      const { el, guardians, relations, settle } = await open();
      guardians().flush([khalid]);
      relations().flush(null, { status, statusText: 'Refused' });
      await settle();
      expect(el.textContent).toContain('خالد');
      expect(el.querySelector('app-skeleton, app-load-failed')).toBeNull();
      expect(el.textContent).not.toContain('students.tabs.siblings');
    },
  );

  it('shows the brothers and sisters to who has other roles in the branch of the student', async () => {
    const { card, relations, settle } = await open([]);
    relations().flush(none);
    await settle();
    expect(card('students.tabs.siblings').textContent).toContain('students.siblings.none');
  });

  it('keeps the family while it is read again after a change, but not for another student', async () => {
    const { el, card, guardians, show } = await open();
    guardians().flush([khalid]);
    await show({ student: { id: 's1', status: 'Withdrawn' } });
    guardians();
    expect(el.textContent).toContain('خالد');
    await show({ student: { id: 's2' } });
    expect(el.textContent).not.toContain('خالد');
    expect(card('students.tabs.guardians').querySelector('app-skeleton')).not.toBeNull();
  });
});
