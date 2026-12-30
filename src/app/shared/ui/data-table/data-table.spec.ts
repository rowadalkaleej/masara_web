import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { DataTable, toApiSort, toPageQuery } from './data-table';

describe('DataTable', () => {
  function open(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [
        DataTable,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(DataTable);
    for (const [name, value] of Object.entries({ paginated: false, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement;
  }
  const columns = [
    { field: 'code', header: 'Code' },
    { field: 'name', header: 'Name' },
  ];

  it('says that it is a table, because a browser forgets it when the rows are drawn as cards', () => {
    const el = open({ columns, items: [{ id: '1', code: 'RUH', name: 'Riyadh' }] });
    const texts = (role: string) =>
      [...el.querySelectorAll(`[role=table] [role=${role}]`)].map((e) => e.textContent!.trim());

    expect(texts('columnheader')).toEqual(['Code', 'Name']);
    expect(texts('cell')).toEqual(['RUH', 'Riyadh']);
    expect(el.querySelectorAll('[role=table] > [role=rowgroup] > [role=row]')).toHaveLength(2);
  });

  it('draws the lines of a list while the first page loads, and says so', () => {
    const el = open({ columns, items: [], loading: true });
    expect(el.querySelector('[role=status]')!.textContent).toContain('common.loading');
    expect(el.querySelectorAll('app-skeleton .line').length).toBeGreaterThan(2);
    expect(el.querySelector('mat-progress-bar')).toBeNull();
  });

  it('keeps the rows while it reads them again, under a progress bar', () => {
    const el = open({ columns, items: [{ id: '1', code: 'RUH', name: 'Riyadh' }], loading: true });
    expect(el.textContent).toContain('Riyadh');
    expect(el.querySelector('mat-progress-bar')!.getAttribute('aria-label')).toBe('common.loading');
    expect(el.querySelector('app-skeleton')).toBeNull();
  });
});

describe('toPageQuery', () => {
  it('converts the 0-based page index to the API 1-based page', () => {
    expect(toPageQuery({ pageIndex: 2, pageSize: 20 })).toEqual({
      page: 3,
      pageSize: 20,
      sort: undefined,
    });
  });

  it('keeps the current sort', () => {
    expect(toPageQuery({ pageIndex: 0, pageSize: 10, sort: '-createdAt' }).sort).toBe('-createdAt');
  });
});

describe('toApiSort', () => {
  it('uses the API sort syntax, with a minus for descending', () => {
    expect(toApiSort({ active: 'createdAt', direction: 'desc' })).toBe('-createdAt');
    expect(toApiSort({ active: 'fullName', direction: 'asc' })).toBe('fullName');
  });

  it('clears the sort when the direction is cleared', () => {
    expect(toApiSort({ active: 'fullName', direction: '' })).toBeUndefined();
  });
});
