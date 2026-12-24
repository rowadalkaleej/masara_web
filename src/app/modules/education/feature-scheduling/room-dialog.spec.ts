import { of, throwError } from 'rxjs';
import { RoomItem } from '../data-access/models';
import { RoomDialog } from './room-dialog';
import { RenderOptions, alertsIn, refusal, render, speech } from './testing';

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
});
