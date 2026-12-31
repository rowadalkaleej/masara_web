import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp } from '@core';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { TeachingAssignmentItem } from '../data-access/models';
import { AssignmentDialog, AssignmentDialogData } from './assignments';

const REMOVE = 'education.assignments.remove';
const data = {
  ...{ branchId: 'ruh', academicYearId: 'y1', terms: [], slot: null, title: 'Reading' },
  assignment: { id: 'a1', version: 3, role: 'Lead' } as TeachingAssignmentItem,
} as unknown as AssignmentDialogData;

describe('the dialog of an assignment', () => {
  it('removes it once, and keeps the focus on "Remove" when the API refuses', async () => {
    const ref = { close: vi.fn() };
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
      ],
    });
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
});
