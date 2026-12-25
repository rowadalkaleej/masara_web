import { TestBed } from '@angular/core/testing';
import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { AuthService } from '@core';
import { ConfirmService } from '../ui/confirm-dialog/confirm.service';
import { unsavedChangesGuard } from './unsaved-changes.guard';

describe('unsavedChangesGuard', () => {
  const ask = vi.fn();
  const isAuthenticated = vi.fn(() => true);
  const leave = (component: unknown) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(component as never, null as never, null as never, null as never),
    );

  beforeEach(() => {
    ask.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfirmService, useValue: { ask } },
        { provide: AuthService, useValue: { isAuthenticated } },
      ],
    });
  });

  it('lets a page without changes go, and one that has no changes to lose', () => {
    expect(leave({ hasUnsavedChanges: () => false })).toBe(true);
    expect(leave({})).toBe(true);
    expect(leave(null)).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks before changes are lost, and does what is answered', async () => {
    ask.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await leave({ hasUnsavedChanges: () => true })).toBe(false);
    expect(await leave({ hasUnsavedChanges: () => true })).toBe(true);
  });

  it('does not hold a page back when the session has ended', () => {
    isAuthenticated.mockReturnValueOnce(false);
    expect(leave({ hasUnsavedChanges: () => true })).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks in both languages', () => {
    void leave({ hasUnsavedChanges: () => true });
    const { titleKey, messageKey, acceptKey } = ask.mock.calls[0][0];
    for (const texts of [ar, en]) {
      for (const key of [titleKey, messageKey, acceptKey]) {
        const [scope, name] = key.split('.');
        expect(
          (texts as unknown as Record<string, Record<string, string>>)[scope][name],
        ).toBeTruthy();
      }
    }
  });
});
