import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';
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

  it('shows the word for a value that has one', async () => {
    TestBed.configureTestingModule({
      imports: [
        AuditTable,
        TranslocoTestingModule.forRoot({
          langs: { en: { audit: { values: { OwnText: { Decision: { '1': 'Edited' } } } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(AuditTable);
    const decided = {
      ...created,
      action: 'Update',
      entityName: 'OwnText',
      oldValues: { Decision: null, Other: 1 },
      newValues: { Decision: 1, Other: 2 },
      changedColumns: ['Decision', 'Other'],
    };
    fixture.componentRef.setInput('load', () =>
      of({ items: [decided], page: 1, pageSize: 10, totalCount: 1 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const values = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.changes bdi')].map(
      (v) => v.textContent,
    );
    expect(values).toEqual(['—', 'Edited', '1', '2']);
  });

  it('starts another history at its first page, with one request', async () => {
    TestBed.configureTestingModule({
      imports: [
        AuditTable,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(AuditTable);
    const loader = () =>
      vi.fn((page: number, pageSize: number) =>
        of({ items: [created], page, pageSize, totalCount: 30 }),
      );
    const draw = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const [first, second] = [loader(), loader()];
    fixture.componentRef.setInput('load', first);
    await draw();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.mat-mdc-paginator-navigation-next')!
      .click();
    await draw();
    expect(first.mock.calls).toEqual([
      [1, 10],
      [2, 10],
    ]);
    fixture.componentRef.setInput('load', second);
    await draw();
    expect(second.mock.calls).toEqual([[1, 10]]);
  });

  it('says that the history could not be loaded instead of that nothing changed, and tries again', async () => {
    TestBed.configureTestingModule({
      imports: [
        AuditTable,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(AuditTable);
    let fails = true;
    fixture.componentRef.setInput('load', () =>
      fails
        ? throwError(() => new Error('503'))
        : of({ items: [created], page: 1, pageSize: 10, totalCount: 1 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('common.loadFailed');
    expect(el.textContent).not.toContain('audit.empty');

    fails = false;
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(el.textContent).toContain('ahmed@example.test');
  });
});
