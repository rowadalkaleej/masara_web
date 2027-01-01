import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp } from '@core';
import { canBePressed, expectFocusOn, expectFocusWaitsOn, tryToClose } from '@shared/testing';
import { TeachingAssignmentItem } from '../data-access/models';
import { AssignmentDialog, AssignmentDialogData } from './assignments';

const REMOVE = 'education.assignments.remove';
const data = {
  ...{ branchId: 'ruh', academicYearId: 'y1', terms: [], slot: null, title: 'Reading' },
  assignment: { id: 'a1', version: 3, role: 'Lead' } as TeachingAssignmentItem,
} as unknown as AssignmentDialogData;

describe('the dialog of an assignment', () => {
  const ref = { close: vi.fn() };
  beforeEach(() => {
    ref.close.mockReset();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttp(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: MatDialogRef, useValue: ref },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
  });

  it('removes it once, and keeps the focus on "Remove" when the API refuses', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AssignmentDialog);
    await fixture.whenStable();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    const remove = buttons.find((b) => b.textContent.includes(REMOVE))!;
    remove.focus();
    remove.click();
    await fixture.whenStable();
    expectFocusWaitsOn(REMOVE);
    for (const button of buttons) button.click();
    await fixture.whenStable();
    expect(ref.close).not.toHaveBeenCalled();
    http
      .expectOne((r) => r.method === 'DELETE')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(canBePressed(expectFocusOn(REMOVE))).toBe(true);
  });

  it('stays open while it is removed, and can be left when the API refuses', async () => {
    TestBed.inject(MatDialog).open(AssignmentDialog, { data });
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    const dialog = () => document.querySelector('app-assignment-dialog');
    [...dialog()!.querySelectorAll('button')].find((b) => b.textContent.includes(REMOVE))!.click();
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).not.toBeNull();

    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.method === 'DELETE')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).toBeNull();
  });

  it('says in its title whose assignment it is', async () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: { ...data, teacher: 'Noura' } });
    const fixture = TestBed.createComponent(AssignmentDialog);
    await fixture.whenStable();
    const title = (fixture.nativeElement as HTMLElement).querySelector('[mat-dialog-title]')!;
    expect(title.textContent.replace(/\s+/g, ' ').trim()).toBe('Reading · Noura');
  });
});
