import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { NotificationService } from '@core';
import { ConfirmService } from '@shared';
import { Subject, of, throwError } from 'rxjs';
import { Mock } from 'vitest';
import { RoomItem } from '../data-access/models';
import { P } from '../data-access/permissions';
import { SchedulingApi } from '../data-access/scheduling.api';
import { TimeOffKind } from '../data-access/time-off';
import { SchedulingSettings } from './scheduling-settings';
import {
  RenderOptions,
  alertsIn,
  buttonIn,
  jeddah,
  nationalDay,
  oldRoom,
  refusal,
  render,
  settings,
  speech,
} from './testing';

const ADD = 'education.scheduling.addTimeOff';
const CALENDAR = 'app-school-calendar-card';
const ROOMS = 'app-rooms-card';
const TIME_OFF = 'app-time-off-card';

async function open(options: RenderOptions & { confirmed?: boolean; dialogResult?: unknown } = {}) {
  const dialog = { open: vi.fn(() => ({ afterClosed: () => of(options.dialogResult) })) };
  const ask = vi.fn(async () => options.confirmed ?? true);
  const screen = await render(SchedulingSettings, {
    ...options,
    providers: [
      { provide: MatDialog, useValue: dialog },
      { provide: ConfirmService, useValue: { ask } },
    ],
  });
  const api = TestBed.inject(SchedulingApi) as unknown as Record<keyof SchedulingApi, Mock>;
  const toasts = () =>
    TestBed.inject(NotificationService)
      .notifications()
      .map((n) => n.messageKey);
  const cards = () => screen.el.querySelectorAll('app-settings-card').length;
  return { ...screen, dialog, ask, api, toasts, cards };
}

describe('SchedulingSettings', () => {
  describe('each part needs its own permission', () => {
    it.each<[string, string[], string[], TimeOffKind[]]>([
      [P.branchCalendarManage, [CALENDAR, TIME_OFF], ['calendarSettings', 'daysOff'], ['daysOff']],
      [P.roomsManage, [ROOMS], ['rooms'], []],
      [P.absencesManage, [TIME_OFF], ['absences'], ['absences']],
    ])('%s', async (permission, shown, called, kinds) => {
      const { el, api, dialog, press, cards } = await open({ permissions: [permission] });

      for (const selector of shown) expect(el.querySelector(selector)).not.toBeNull();
      expect(cards()).toBe(shown.length);
      const asked = Object.entries(api)
        .filter(([, call]) => call.mock.calls.length)
        .map(([name]) => name);
      expect(asked.sort()).toEqual(called);

      if (!kinds.length) {
        expect(buttonIn(el, ADD)).toBeUndefined();
      } else {
        await press(ADD);
        expect(dialog.open).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ data: { branchId: 'ruh', kinds } }),
        );
      }
    });

    it('all three: every part, and one action for both choices', async () => {
      const { dialog, press, cards } = await open();
      expect(cards()).toBe(4);
      await press(ADD);
      expect(dialog.open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ data: { branchId: 'ruh', kinds: ['daysOff', 'absences'] } }),
      );
    });
  });

  describe('the branch', () => {
    it('asks for one when none is active, and calls nothing', async () => {
      const { el, api, cards } = await open({ branch: null });
      expect(el.querySelector('app-empty-state')!.textContent).toContain('education.noBranch');
      expect(cards()).toBe(0);
      expect(buttonIn(el, ADD)).toBeUndefined();
      for (const call of Object.values(api)) expect(call).not.toHaveBeenCalled();
    });

    it('never shows an answer for the branch the user switched away from', async () => {
      const answers: Record<string, Subject<RoomItem[]>> = {
        ruh: new Subject(),
        jed: new Subject(),
      };
      const { el, switchTo, settle } = await open({
        permissions: [P.roomsManage],
        api: { rooms: vi.fn((id: string) => answers[id]) },
      });
      await switchTo(jeddah);
      answers['jed'].next([{ ...speech, name: 'Jeddah room' }]);
      answers['ruh'].next([{ ...speech, name: 'Riyadh room' }]);
      await settle();
      expect(el.textContent).toContain('Jeddah room');
      expect(el.textContent).not.toContain('Riyadh room');
    });

    it('starts again for the new branch, without what was typed for the last one', async () => {
      const { el, api, type, switchTo } = await open({ permissions: [P.branchCalendarManage] });
      type('#length-hours', '9');
      await switchTo(jeddah);
      expect(api.calendarSettings).toHaveBeenLastCalledWith('jed');
      expect(el.querySelector<HTMLInputElement>('#length-hours')!.value).toBe('5');
    });
  });

  it.each([
    [P.branchCalendarManage, 'calendarSettings', 'education.scheduling.calendarFailed', settings],
    [P.branchCalendarManage, 'daysOff', 'education.scheduling.daysOff.failed', []],
    [P.roomsManage, 'rooms', 'education.scheduling.rooms.failed', []],
    [P.absencesManage, 'absences', 'education.scheduling.absences.failed', []],
  ])(
    '%s: says that reading %s failed, and reads it again',
    async (permission, read, key, value) => {
      const answer = vi
        .fn()
        .mockReturnValueOnce(throwError(() => refusal('unexpected', 503)))
        .mockReturnValue(of(value));
      const { el, press } = await open({ permissions: [permission], api: { [read]: answer } });
      expect(alertsIn(el)).toEqual([key]);
      expect(el.textContent).not.toContain('.empty');
      await press('education.scheduling.retry');
      expect(answer).toHaveBeenCalledTimes(2);
      expect(alertsIn(el)).toEqual([]);
    },
  );

  describe('rooms', () => {
    const rooms = { permissions: [P.roomsManage] };

    it('lists all of them with their state; an active one can be deactivated, another activated', async () => {
      const { el } = await open(rooms);
      const rows = [...el.querySelectorAll('tr.mat-mdc-row')];
      expect(rows.map((r) => r.querySelector('bdi')!.textContent)).toEqual([
        speech.name,
        oldRoom.name,
      ]);
      expect(rows.map((r) => r.querySelector('app-status-badge')!.textContent)).toEqual([
        'status.active',
        'status.inactive',
      ]);
      const names = (row: Element) =>
        [...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
      expect(rows.map(names)).toEqual([
        ['education.scheduling.rooms.renameNamed', 'education.scheduling.rooms.deactivateNamed'],
        ['education.scheduling.rooms.renameNamed', 'education.scheduling.rooms.activateNamed'],
      ]);
    });

    it('adds one, renames one, and reads the list again', async () => {
      const { api, dialog, press, toasts } = await open({ ...rooms, dialogResult: speech });
      await press('education.scheduling.rooms.add');
      expect(dialog.open).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ data: { branchId: 'ruh', room: undefined } }),
      );
      await press('education.scheduling.rooms.renameNamed');
      expect(dialog.open).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ data: { branchId: 'ruh', room: speech } }),
      );
      expect(toasts()).toEqual([
        'education.scheduling.rooms.added',
        'education.scheduling.rooms.renamed',
      ]);
      expect(api.rooms).toHaveBeenCalledTimes(3);
    });

    it('deactivates one once it is confirmed', async () => {
      const { api, ask, press, toasts } = await open(rooms);
      await press('education.scheduling.rooms.deactivateNamed');
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ params: { name: speech.name } }));
      expect(api.deactivateRoom).toHaveBeenCalledExactlyOnceWith('ruh', speech.id);
      expect(toasts()).toEqual(['education.scheduling.rooms.deactivated']);
      expect(api.rooms).toHaveBeenCalledTimes(2);
    });

    it('does nothing when it is not confirmed', async () => {
      const { api, press } = await open({ ...rooms, confirmed: false });
      await press('education.scheduling.rooms.deactivateNamed');
      expect(api.deactivateRoom).not.toHaveBeenCalled();
    });

    it('says why a room of an inactive branch stays active', async () => {
      const { press, toasts } = await open({
        ...rooms,
        api: { deactivateRoom: () => throwError(() => refusal('organization.branch.inactive')) },
      });
      await press('education.scheduling.rooms.deactivateNamed');
      expect(toasts()).toEqual(['education.scheduling.errors.branch_inactive']);
    });

    it('activates one without asking', async () => {
      const { api, ask, press, toasts } = await open(rooms);
      await press('education.scheduling.rooms.activateNamed');
      expect(ask).not.toHaveBeenCalled();
      expect(api.activateRoom).toHaveBeenCalledExactlyOnceWith('ruh', oldRoom.id);
      expect(toasts()).toEqual(['education.scheduling.rooms.activated']);
      expect(api.rooms).toHaveBeenCalledTimes(2);
    });

    it('says why a room was not activated, and reads the list again', async () => {
      const { api, press, toasts } = await open({
        ...rooms,
        api: { activateRoom: () => throwError(() => refusal('organization.branch.inactive')) },
      });
      await press('education.scheduling.rooms.activateNamed');
      expect(toasts()).toEqual(['education.scheduling.errors.branch_inactive']);
      expect(api.rooms).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['activateRoom', 'success', 'activateNamed'],
      ['activateRoom', 'failure', 'activateNamed'],
      ['deactivateRoom', 'success', 'deactivateNamed'],
      ['deactivateRoom', 'failure', 'deactivateNamed'],
    ])('%s is sent once, until its %s', async (call, outcome, label) => {
      const answer = new Subject<void>();
      const send = vi.fn().mockReturnValueOnce(answer).mockReturnValue(of(undefined));
      const { el, press, settle, toasts } = await open({ ...rooms, api: { [call]: send } });
      const button = (name: string) => buttonIn(el, `education.scheduling.rooms.${name}`)!;
      // A double click: the second one comes before the button waits.
      button(label).click();
      button(label).click();
      await settle();
      expect(send).toHaveBeenCalledTimes(1);
      const waits = (name: string) => button(name).getAttribute('aria-disabled') === 'true';
      expect(waits('activateNamed')).toBe(true);
      expect(waits('deactivateNamed')).toBe(true);

      if (outcome === 'success') answer.next();
      else answer.error(refusal('organization.branch.inactive'));
      await settle();
      expect(toasts()).toHaveLength(1);
      expect(waits('activateNamed')).toBe(false);
      expect(waits('deactivateNamed')).toBe(false);
      await press(`education.scheduling.rooms.${label}`);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['renameNamed', 'renameNamed'],
      ['deactivateNamed', 'activateNamed'],
    ])(
      '"%s" keeps the focus and does nothing until the rooms are read again',
      async (label, after) => {
        const answers: Subject<RoomItem[]>[] = [];
        const read = () => (answers.push(new Subject()), answers.at(-1)!);
        const { el, api, dialog, press, settle } = await open({ ...rooms, api: { rooms: read } });
        const answer = async (room: RoomItem) => {
          answers.at(-1)!.next([room]);
          await settle();
        };
        await answer(speech);
        const button = buttonIn(el, `education.scheduling.rooms.${label}`)!;
        button.focus();
        await press(`education.scheduling.rooms.${label}`);
        const calls = () => dialog.open.mock.calls.length + api.deactivateRoom.mock.calls.length;
        expect(calls()).toBe(1);
        expect(answers).toHaveLength(2);
        expect(document.activeElement).toBe(button);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        await press(`education.scheduling.rooms.${label}`);
        expect(calls()).toBe(1);

        await answer({ ...speech, isActive: label === 'renameNamed' });
        expect(document.activeElement).toBe(buttonIn(el, `education.scheduling.rooms.${after}`));
        expect(document.activeElement!.getAttribute('aria-disabled')).toBeNull();
      },
    );

    it('says that a room was activated, not added, when the add dialog did that', async () => {
      const { api, press, toasts } = await open({ ...rooms, dialogResult: 'activated' });
      await press('education.scheduling.rooms.add');
      expect(toasts()).toEqual(['education.scheduling.rooms.activated']);
      expect(api.rooms).toHaveBeenCalledTimes(2);
    });

    it('says that there are none', async () => {
      const { el } = await open({ ...rooms, api: { rooms: () => of([]) } });
      expect(el.textContent).toContain('education.scheduling.rooms.empty');
    });
  });

  describe('days off and absences', () => {
    it.each(['Asia/Riyadh', 'America/New_York', 'Pacific/Kiritimati'])(
      'shows the dates as the API gives them (%s)',
      async (timeZone) => {
        const { el } = await open({ timeZone });
        const rows = [...el.querySelectorAll(`${TIME_OFF} tr.mat-mdc-row`)].map((r) =>
          [...r.querySelectorAll('bdi')].map((b) => b.textContent),
        );
        expect(rows).toEqual([
          [nationalDay.nameEn, '23/09/2026', '24/09/2026'],
          ['Noura Saad', '10/01/2027', '10/01/2027'],
        ]);
      },
    );

    it.each([
      [P.branchCalendarManage, 'daysOff', 'removeDayOff', 'd1', 'removeRangeMessage'],
      [P.absencesManage, 'absences', 'removeAbsence', 'a1', 'removeMessage'],
    ] as const)(
      '%s: removes one once it is confirmed',
      async (permission, kind, call, id, message) => {
        const { api, ask, press, toasts } = await open({ permissions: [permission] });
        await press(`education.scheduling.${kind}.removeNamed`);
        expect(ask).toHaveBeenCalledWith(
          expect.objectContaining({ messageKey: `education.scheduling.${kind}.${message}` }),
        );
        expect(api[call]).toHaveBeenCalledExactlyOnceWith('ruh', id);
        expect(toasts()).toEqual([`education.scheduling.${kind}.removed`]);
        expect(api[kind]).toHaveBeenCalledTimes(2);
      },
    );

    it('gives the focus of a removed one to the next one, and after the last one to the title', async () => {
      const later = { ...nationalDay, id: 'd2' };
      const daysOff = vi
        .fn()
        .mockReturnValueOnce(of([nationalDay, later]))
        .mockReturnValueOnce(of([later]))
        .mockReturnValue(of([]));
      const { el, press } = await open({
        permissions: [P.branchCalendarManage],
        api: { daysOff },
      });
      const NAME = 'education.scheduling.daysOff.removeNamed';
      buttonIn(el, NAME)!.focus();
      await press(NAME);
      expect(document.activeElement).toBe(buttonIn(el, NAME));
      await press(NAME);
      expect(document.activeElement).toBe(el.querySelector(`${TIME_OFF} h2`));
    });

    it('removes nothing when it is not confirmed', async () => {
      const { api, press } = await open({ confirmed: false });
      await press('education.scheduling.daysOff.removeNamed');
      await press('education.scheduling.absences.removeNamed');
      expect(api.removeDayOff).not.toHaveBeenCalled();
      expect(api.removeAbsence).not.toHaveBeenCalled();
    });

    it.each(['daysOff', 'absences'] as const)('reads %s again after one is added', async (kind) => {
      const { api, press, toasts } = await open({ dialogResult: kind });
      await press(ADD);
      expect(toasts()).toEqual([`education.scheduling.${kind}.added`]);
      expect(api.daysOff).toHaveBeenCalledTimes(kind === 'daysOff' ? 2 : 1);
      expect(api.absences).toHaveBeenCalledTimes(kind === 'absences' ? 2 : 1);
    });
  });
});
