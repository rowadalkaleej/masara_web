import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { AuthService, EffectiveSettingsService, NotificationService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { AcademicYearDetailsPage, AcademicYears } from './academic-years';

const year = {
  id: 'y1',
  nameAr: 'عام',
  nameEn: 'Year',
  startDate: '2026-08-30',
  endDate: '2027-06-24',
  status: 'Active',
  version: 1,
  terms: [
    {
      id: 't1',
      nameAr: 'فصل',
      nameEn: 'Term',
      sequence: 1,
      kind: 'Regular',
      startDate: '2026-08-30',
      endDate: '2027-01-07',
      status: 'Current',
    },
  ],
};

describe('academic years', () => {
  const open = async <T>(
    page: new () => T,
    inputs: Record<string, unknown> = {},
    { canManage = false } = {},
  ) => {
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: EducationApi,
          useValue: { years: () => of([year]), year: () => of(year) },
        },
        {
          provide: AuthService,
          useValue: { hasPermission: () => canManage, permissions: signal(new Set()) },
        },
        { provide: NotificationService, useValue: {} },
        {
          provide: EffectiveSettingsService,
          useValue: { dateFormat: signal('dd/MM/yyyy'), calendar: signal('gregorian') },
        },
      ],
    });
    const fixture = TestBed.createComponent(page);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const words = (el: Element) => el.textContent.replace(/[\u2066-\u2069]/g, '').trim();

  it('lists each year with its first and last day in the format of the school', async () => {
    expect(words(await open(AcademicYears))).toContain('30/08/2026 – 24/06/2027');
  });

  it('shows the days of a year and of its terms in the format of the school', async () => {
    const text = words(await open(AcademicYearDetailsPage, { id: 'y1' }));
    expect(text).toContain('30/08/2026 – 24/06/2027');
    // In the table, and in the list that stands for the bar.
    expect(text.split('30/08/2026 – 07/01/2027')).toHaveLength(3);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('has the terms of a year in a list, each value under its heading', async () => {
    const el = await open(AcademicYearDetailsPage, { id: 'y1' }, { canManage: true });
    const list = el.querySelector('app-data-table')!;
    expect([...list.querySelectorAll('th')].map(words)).toEqual([
      '#',
      'en.definitions.fields.name',
      'en.education.fields.kind',
      'en.education.fields.dates',
      'en.definitions.fields.status',
      'en.common.actions',
    ]);
    const cells = [...list.querySelectorAll('tbody tr td')];
    expect(cells.slice(0, 5).map(words)).toEqual([
      '1',
      'فصل',
      'en.education.terms.kinds.Regular',
      '30/08/2026 – 07/01/2027',
      'en.education.status.Current',
    ]);
    expect(
      [...cells[5].querySelectorAll('button')].map((b) => b.getAttribute('aria-label')),
    ).toEqual(['en.definitions.actions.edit فصل', 'en.definitions.actions.delete فصل']);
  });

  it('has no column of buttons for who only reads the year', async () => {
    const el = await open(AcademicYearDetailsPage, { id: 'y1' });
    expect(el.querySelectorAll('app-data-table th')).toHaveLength(5);
    expect(el.querySelector('app-data-table button')).toBeNull();
  });
});
