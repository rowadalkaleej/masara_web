import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { provideTheme } from '@core';
import { AuditEntry, AuditTable } from './audit-table';

const created: AuditEntry = {
  id: 'a1',
  timestamp: '2026-11-20T10:00:00Z',
  action: 'Create',
  entityName: 'Branch',
  entityId: 'b1',
  module: 'Organization',
  userId: null,
  userEmail: 'ahmed@example.test',
  oldValues: null,
  newValues: { Id: 'b1', CompanyId: 'c1', City: 'Makkah', Email: null, SomethingNew: 'x' },
  changedColumns: [],
};

describe('AuditTable', () => {
  it('names entities and fields in the reader language and hides bookkeeping and empty columns', async () => {
    TestBed.configureTestingModule({
      imports: [
        AuditTable,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { audit: { fields: { City: 'City name' }, entities: { Branch: 'Branch record' } } },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(AuditTable);
    fixture.componentRef.setInput('load', () =>
      of({ items: [created], page: 1, pageSize: 10, totalCount: 1 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('Branch record');
    expect(text).toContain('City name');
    expect(text).toContain('SomethingNew'); // no translation: the raw name
    expect(text).not.toContain('CompanyId');
    expect(text).not.toContain('Email');
  });
});
