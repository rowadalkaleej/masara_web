import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { Loaded } from '@shared';
import { ifAllowed } from '../data-access/answer';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, addNewGuardian, openPart, typeIn } from '../testing';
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
/** The family record after so many saves, with the housing that was saved last. */
const family = (version: number, housingType: string) => ({
  ...none,
  family: { id: 'f1', address: {}, members: [], housingType, version },
});
const CHANGED_MEANWHILE = [
  { code: 'common.concurrency_conflict' },
  { status: 409, statusText: 'Conflict' },
] as const;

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

  it('reads the guardians again when the dialog closes after somebody else had changed that one', async () => {
    const { el, guardians, http, settle } = await open();
    guardians().flush([editable(1)]);
    await settle();
    const edit = el.querySelector<HTMLButtonElement>(
      'button[aria-label="students.guardians.edit"]',
    )!;
    const dialog = () => document.querySelector('app-guardian-dialog');
    const submit = async () => {
      dialog()!
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      return http.expectOne({ method: 'PUT', url: '/api/v1/students/s1/parents/g1' });
    };
    const cancel = async () => {
      dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await settle();
    };
    edit.click();
    await settle();
    await cancel();
    http.expectNone('/api/v1/students/s1/parents');

    edit.click();
    await settle();
    (await submit()).flush(...CHANGED_MEANWHILE);
    await settle();
    expect(dialog()).not.toBeNull();
    await cancel();
    expect(edit.getAttribute('aria-disabled')).toBe('true');
    guardians().flush([editable(2)]);
    await settle();
    edit.click();
    await settle();
    expect((await submit()).request.body.parentVersion).toBe(2);
  });

  describe('after a guardian was removed', () => {
    const REMOVE = 'button[aria-label="common.remove"]';
    const guardian = (userId: string) => ({ ...khalid, userId });

    /** The guardians g1, g2 and g3, of whom this one was removed with the keyboard. The list is not read again yet. */
    async function remove(index: number) {
      const page = await open();
      page.guardians().flush([guardian('g1'), guardian('g2'), guardian('g3')]);
      await page.settle();
      const shown = page.card('students.tabs.guardians');
      const buttons = () => [...shown.querySelectorAll<HTMLButtonElement>(REMOVE)];
      const removed = buttons()[index];
      removed.focus();
      removed.click();
      await page.settle();
      document
        .querySelector<HTMLButtonElement>('app-confirm-dialog button[matButton="filled"]')!
        .click();
      await vi.waitFor(() => expect(document.querySelector('app-confirm-dialog')).toBeNull());
      await page.settle();
      page.http
        .expectOne({ method: 'DELETE', url: `/api/v1/students/s1/parents/g${index + 1}` })
        .flush(null);
      await page.settle();
      expect(document.activeElement).toBe(removed);
      const left = ['g1', 'g2', 'g3'].filter((_, i) => i !== index).map(guardian);
      return { ...page, shown, buttons, left };
    }

    it('the focus goes to "Remove" of the next one', async () => {
      const { guardians, settle, buttons, left } = await remove(1);
      guardians().flush(left);
      await settle();
      expect(buttons()).toHaveLength(2);
      expect(document.activeElement).toBe(buttons()[1]);
    });

    it('the focus goes to "Add" when it was the last one in the list', async () => {
      const { guardians, settle, shown, left } = await remove(2);
      guardians().flush(left);
      await settle();
      expect(document.activeElement!.textContent).toContain('students.guardians.add');
      expect(shown.contains(document.activeElement)).toBe(true);
    });

    it('the focus goes to the title of the card when nothing can be added', async () => {
      const { guardians, settle, shown } = await remove(0);
      guardians().flush(null, UNAVAILABLE);
      await settle();
      expect(document.activeElement).toBe(shown.querySelector('h2'));
    });

    it('the focus stays with who went elsewhere meanwhile', async () => {
      const { guardians, settle, shown, left } = await remove(1);
      const add = [...shown.querySelectorAll('button')].find((b) =>
        b.textContent.includes('students.guardians.add'),
      )!;
      add.focus();
      guardians().flush(left);
      await settle();
      expect(document.activeElement).toBe(add);
    });

    it('who pressed on the page meanwhile gets no focus', async () => {
      const { guardians, settle, left } = await remove(1);
      (document.activeElement as HTMLElement).blur();
      document.body.click();
      guardians().flush(left);
      await settle();
      expect(document.activeElement).toBe(document.body);
    });
  });

  describe('the family record', () => {
    const told = () =>
      TestBed.inject(NotificationService)
        .notifications()
        .map((n) => n.messageKey);

    async function openRecord() {
      let read!: () => void;
      const part = await openPart(FileFamily, [SP.parentsManage], () => {
        const api = inject(StudentsApi);
        const relations = Loaded.now(() => ifAllowed(api.relations('s1')));
        read = () => relations.reload();
        return { student: { id: 's1' }, relations };
      });
      const { el, http, settle } = part;
      http.expectOne('/api/v1/students/s1/parents').flush([]);
      const answer = async (body: object) => {
        http.expectOne('/api/v1/students/s1/relations').flush(body);
        await settle();
      };
      await answer(family(1, 'شقة'));
      const edit = () =>
        [...el.querySelectorAll('button')].find((b) =>
          b.textContent.includes('students.family.edit'),
        )!;
      return {
        ...{ el, http, answer, edit, settle },
        /** Somebody or something else has it read again. */
        readAgain: async () => {
          read();
          await settle();
        },
        press: async () => {
          edit().click();
          await settle();
        },
        cancel: async () => {
          [...el.querySelectorAll('button')]
            .find((b) => b.textContent.includes('common.cancel'))!
            .click();
          await settle();
        },
        nothingAsked: () => http.expectNone('/api/v1/students/s1/relations'),
        housing: () => el.querySelector<HTMLInputElement>('#family-housing')?.value,
        save: async (housing: string) => {
          await typeIn('family-housing', housing);
          el.querySelector('app-family-fields')!
            .closest('form')!
            .dispatchEvent(new Event('submit', { cancelable: true }));
          await settle();
          return http.expectOne({ method: 'PUT', url: '/api/v1/students/families/f1' });
        },
      };
    }

    it('is edited again only once it is read again, and then from what was saved', async () => {
      const { answer, edit, press, housing, save, settle } = await openRecord();
      await press();
      const first = await save('فيلا');
      expect(first.request.headers.get('If-Match')).toBe('"1"');
      first.flush({ ...family(2, 'فيلا').family });
      await settle();
      expect(edit().getAttribute('aria-disabled')).toBe('true');
      await press();
      expect(housing()).toBeUndefined();

      await answer(family(2, 'فيلا'));
      expect(edit().getAttribute('aria-disabled')).toBeNull();
      await press();
      expect(housing()).toBe('فيلا');
      expect((await save('دور')).request.headers.get('If-Match')).toBe('"2"');
    });

    it('is read again as soon as a save is refused because somebody else had changed it', async () => {
      const { answer, press, cancel, nothingAsked, housing, save, settle } = await openRecord();
      await press();
      await cancel();
      nothingAsked();

      await press();
      (await save('دور')).flush(...CHANGED_MEANWHILE);
      await settle();
      await answer(family(2, 'فيلا'));
      // What was typed stays, and so does the message. It is still saved over the version that filled the form, which the API refuses.
      expect(housing()).toBe('دور');
      expect(told()).toEqual(['errors.concurrencyConflict']);
      const again = await save('دور');
      expect(again.request.headers.get('If-Match')).toBe('"1"');
      again.flush(...CHANGED_MEANWHILE);
      await settle();
      await answer(family(2, 'فيلا'));

      await cancel();
      nothingAsked();
      await press();
      expect(housing()).toBe('فيلا');
      expect((await save('دور')).request.headers.get('If-Match')).toBe('"2"');
    });

    it('keeps what was typed when it cannot be read again after that', async () => {
      const { el, press, housing, save, settle, http } = await openRecord();
      await press();
      (await save('دور')).flush(...CHANGED_MEANWHILE);
      await settle();
      http.expectOne('/api/v1/students/s1/relations').flush(null, UNAVAILABLE);
      await settle();
      expect(housing()).toBe('دور');
      expect(el.querySelector('app-load-failed')).not.toBeNull();
    });

    it('is saved over the version that filled the form, also when a newer one is there by then', async () => {
      const { answer, press, housing, save, readAgain } = await openRecord();
      await press();
      await readAgain();
      await answer(family(2, 'فيلا'));
      expect(housing()).toBe('شقة');
      expect((await save('دور')).request.headers.get('If-Match')).toBe('"1"');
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
