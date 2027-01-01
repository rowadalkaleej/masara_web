import { Subject, of, throwError } from 'rxjs';
import { RoomItem } from '../data-access/models';
import { RoomDialog } from './room-dialog';
import {
  RenderOptions,
  alertsIn,
  buttonIn,
  oldRoom,
  refusal,
  render,
  speech,
  takenByInactive,
} from './testing';
import { expectFocusWaitsOn } from '@shared/testing';

const NAME = '#room-name';
const open = (api: RenderOptions['api'], room?: RoomItem) =>
  render(RoomDialog, { api, data: { branchId: 'ruh', room } });

describe('RoomDialog', () => {
  it('adds a room by its name only', async () => {
    const addRoom = vi.fn(() => of(speech));
    const { type, submit, ref } = await open({ addRoom });
    type(NAME, '  Room A ');
    await submit();
    expect(addRoom).toHaveBeenCalledExactlyOnceWith('ruh', 'Room A');
    expect(ref.close).toHaveBeenCalledWith(speech);
  });

  it.each([
    ['of spaces', '   ', 'validation.required'],
    ['of more than 100 characters', 'x'.repeat(101), 'validation.max_length'],
  ])('refuses a name %s', async (_, name, key) => {
    const addRoom = vi.fn();
    const { el, type, submit } = await open({ addRoom });
    type(NAME, name);
    await submit();
    expect(alertsIn(el)).toEqual([key]);
    expect(addRoom).not.toHaveBeenCalled();
  });

  it('shows at the field that the name is taken, and lets it be tried again', async () => {
    const addRoom = vi.fn(() => throwError(() => refusal('iep.rooms.name_taken')));
    const { el, type, submit, ref } = await open({ addRoom });
    type(NAME, 'Room A');
    await submit();
    expect(el.querySelector('app-form-field [role="alert"]')!.textContent).toBe(
      'education.scheduling.errors.room_name_taken',
    );
    expect(ref.close).not.toHaveBeenCalled();
    await submit();
    expect(addRoom).toHaveBeenCalledTimes(2);
  });

  it('says that the branch is inactive, and keeps the name', async () => {
    const { el, type, submit, ref } = await open({
      addRoom: () => throwError(() => refusal('organization.branch.inactive')),
    });
    type(NAME, 'Room A');
    await submit();
    expect(alertsIn(el)).toEqual(['education.scheduling.errors.branch_inactive']);
    expect(el.querySelector<HTMLInputElement>(NAME)!.value).toBe('Room A');
    expect(ref.disableClose).toBe(false);
  });

  it('renames with the version of the room, and with the latest one after a conflict', async () => {
    const renameRoom = vi
      .fn()
      .mockReturnValueOnce(throwError(() => refusal('common.concurrency_conflict')))
      .mockReturnValue(of(speech));
    const room = vi.fn(() => of({ ...speech, name: 'Theirs', version: 9 }));
    const { el, type, submit, ref } = await open({ renameRoom, room }, speech);
    expect(el.querySelector<HTMLInputElement>(NAME)!.value).toBe(speech.name);
    type(NAME, 'Mine');
    await submit();
    expect(renameRoom).toHaveBeenLastCalledWith('ruh', 'r1', 'Mine', 3);
    expect(el.querySelector<HTMLInputElement>(NAME)!.value).toBe('Theirs');
    expect(alertsIn(el)).toEqual(['definitions.errors.concurrency_conflict']);
    type(NAME, 'Mine');
    await submit();
    expect(renameRoom).toHaveBeenLastCalledWith('ruh', 'r1', 'Mine', 9);
    expect(ref.close).toHaveBeenCalledWith(speech);
  });

  describe('a name that a deactivated room has', () => {
    const TAKEN = 'education.scheduling.errors.room_name_taken_inactive';
    const ACTIVATE = 'education.scheduling.rooms.activateNamed';
    const fieldError = (el: HTMLElement) =>
      el.querySelector('app-form-field [role="alert"]')?.textContent;

    async function refused(api: RenderOptions['api'] = {}) {
      const addRoom = vi.fn(() => throwError(() => takenByInactive(oldRoom)));
      const screen = await open({ addRoom, ...api });
      screen.type(NAME, 'OLD ROOM');
      await screen.submit();
      return { ...screen, addRoom };
    }

    it('offers to activate that room, and activates it instead of adding one', async () => {
      const activateRoom = vi.fn(() => of(undefined));
      const { el, press, ref, addRoom } = await refused({ activateRoom });
      expect(fieldError(el)).toBe(TAKEN);
      expect(el.textContent).toContain('education.scheduling.rooms.activateInstead');
      expect(ref.close).not.toHaveBeenCalled();
      // Enter in the name must still save the form.
      expect(buttonIn(el, ACTIVATE)!.type).toBe('button');
      await press(ACTIVATE);
      expect(activateRoom).toHaveBeenCalledExactlyOnceWith('ruh', oldRoom.id);
      expect(addRoom).toHaveBeenCalledTimes(1);
      expect(ref.close).toHaveBeenCalledExactlyOnceWith('activated');
    });

    it('stays open, and takes nothing else, while the room is being activated', async () => {
      const activateRoom = vi.fn(() => new Subject());
      const { el, press, ref } = await refused({ activateRoom });
      buttonIn(el, ACTIVATE)!.focus();
      await press(ACTIVATE);
      expectFocusWaitsOn(ACTIVATE);
      expect(ref.disableClose).toBe(true);
      const buttons = [...el.querySelectorAll('button')];
      for (const button of buttons) button.click();
      expect(buttons.map((b) => b.getAttribute('aria-disabled'))).toEqual(['true', 'true', 'true']);
      expect(activateRoom).toHaveBeenCalledTimes(1);
      expect(ref.close).not.toHaveBeenCalled();
    });

    it('says why the room was not activated, and lets it be tried again', async () => {
      const activateRoom = vi.fn(() => throwError(() => refusal('organization.branch.inactive')));
      const { el, press, ref } = await refused({ activateRoom });
      await press(ACTIVATE);
      expect(el.querySelector('.alert')!.textContent).toBe(
        'education.scheduling.errors.branch_inactive',
      );
      expect(ref.close).not.toHaveBeenCalled();
      expect(ref.disableClose).toBe(false);
      await press(ACTIVATE);
      expect(activateRoom).toHaveBeenCalledTimes(2);
    });

    it('takes the offer back as soon as the name is changed', async () => {
      const { el, type, settle } = await refused();
      expect(buttonIn(el, ACTIVATE)).toBeDefined();
      type(NAME, 'OLD ROOM 2');
      await settle();
      expect(buttonIn(el, ACTIVATE)).toBeUndefined();
      expect(alertsIn(el)).toEqual([]);
    });

    it('only says so at the name when renaming', async () => {
      const renameRoom = vi.fn(() => throwError(() => takenByInactive(oldRoom)));
      const { el, type, submit, ref } = await open({ renameRoom }, speech);
      type(NAME, 'Old room');
      await submit();
      expect(fieldError(el)).toBe(TAKEN);
      expect(alertsIn(el)).toEqual([TAKEN]);
      expect(buttonIn(el, ACTIVATE)).toBeUndefined();
      expect(ref.close).not.toHaveBeenCalled();
    });
  });

  it.each([
    [undefined, 'education.scheduling.rooms.add'],
    [speech, `education.scheduling.rooms.rename · ${speech.name}`],
  ])('says in its title which room it renames (%#)', async (room, title) => {
    const { el } = await open({}, room);
    const shown = el.querySelector('[mat-dialog-title]')!;
    expect(shown.textContent.replace(/\s+/g, ' ').trim()).toBe(title);
  });
});
