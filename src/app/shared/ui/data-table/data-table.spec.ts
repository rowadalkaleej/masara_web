import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageService } from '@core';
import { DataTable, toApiSort, toPageQuery } from './data-table';

describe('DataTable', () => {
  let fixture: ComponentFixture<DataTable<unknown>>;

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
    fixture = TestBed.createComponent(DataTable);
    for (const [name, value] of Object.entries({ name: 'Branches', paginated: false, ...inputs })) {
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

  it('has a name, for who goes from table to table with a screen reader', () => {
    const el = open({ columns, items: [] });
    expect(el.querySelector('[role=table]')!.getAttribute('aria-label')).toBe('Branches');
  });

  it('marks a name in the other language, in a cell that the page does not draw itself', () => {
    const el = open({ columns, items: [{ id: '1', code: 'RUH', name: 'الرياض' }] });
    void TestBed.inject(LanguageService).use('en');
    fixture.detectChanges();
    expect(el.querySelector('[lang]')!.textContent).toBe('الرياض');
    expect(el.querySelector<HTMLElement>('[lang]')!.lang).toBe('ar');
  });

  it('describes a header that sorts in the language of the page, not in the English of Material', () => {
    const el = open({ columns: [{ ...columns[0], sortable: true }], items: [] });
    const header = el.querySelector('th [role=button]')!;
    const description = document.getElementById(header.getAttribute('aria-describedby')!)!;
    expect(description.textContent).toBe('table.sort');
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

  it('says that the list could not be read, without a page or a count, and asks to try again', () => {
    const el = open({ columns, items: [], paginated: true, failed: true });
    expect(el.querySelector('[role=alert]')!.textContent).toBe('common.loadFailed');
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('mat-paginator')).toBeNull();
    const retried = vi.fn();
    fixture.componentInstance.retry.subscribe(retried);
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    expect(retried).toHaveBeenCalledOnce();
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
