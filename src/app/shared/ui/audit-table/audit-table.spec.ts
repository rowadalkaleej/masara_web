import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject, of, throwError } from 'rxjs';
import { LanguageService, provideTheme } from '@core';
import { AuditEntry, AuditPage, AuditTable } from './audit-table';
import { AuditReferences } from './record-names';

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

  it('tells a change by somebody whom the reader may not see from one by nobody', async () => {
    TestBed.configureTestingModule({
      imports: [
        AuditTable,
        TranslocoTestingModule.forRoot({
          langs: { en: { audit: { nameUnavailable: 'Name not available' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(AuditTable);
    const items = [
      created,
      { ...created, id: 'a2', userEmail: null, isActorHidden: true },
      { ...created, id: 'a3', userEmail: null },
    ];
    fixture.componentRef.setInput('load', () =>
      of({ items, page: 1, pageSize: 10, totalCount: 3 }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
    expect(rows.map((row) => row.querySelectorAll('td')[1].textContent.trim())).toEqual([
      'ahmed@example.test',
      'Name not available',
      '—',
    ]);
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
    const values = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('.changes .muted > app-sentence'),
    ].map((v) => v.textContent);
    expect(values).toEqual(['—', 'Edited', '1', '2']);
  });

  it.each([403, 404])('shows nothing, and says so, when the API refuses it: %i', async (status) => {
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
    const refused = vi.fn();
    fixture.componentInstance.refused.subscribe(refused);
    fixture.componentRef.setInput('load', () => throwError(() => ({ status, code: 'x' })));
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toBe('');
    expect(refused).toHaveBeenCalledOnce();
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

  it('says that nothing changed only once the history has been read', async () => {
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
    const answer = new Subject<AuditPage>();
    fixture.componentRef.setInput('load', () => answer);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('audit.empty');
    answer.next({ items: [], page: 1, pageSize: 10, totalCount: 0 });
    await fixture.whenStable();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('audit.empty');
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

  describe('tells what people changed, in words', () => {
    const NIL = '00000000-0000-0000-0000-00000000000';
    const words = {
      audit: {
        gone: 'No longer exists',
        nameUnavailable: 'Name not available',
        notShown: 'Changed (value not shown)',
        noDetails: 'No details to show',
        values: { Branch: { Days: { '0': 'Sunday', '1': 'Monday' } } },
        fields: { Home_City: 'Home city' },
      },
      definitions: { yes: 'Yes', no: 'No' },
    };

    async function lines(row: Partial<AuditEntry>, references: AuditReferences = {}) {
      TestBed.configureTestingModule({
        imports: [
          AuditTable,
          TranslocoTestingModule.forRoot({
            langs: { en: words },
            translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          }),
        ],
        providers: [provideTheme()],
      });
      await TestBed.inject(LanguageService).use('en');
      const fixture = TestBed.createComponent(AuditTable);
      fixture.componentRef.setInput('references', references);
      fixture.componentRef.setInput('load', () =>
        of({ items: [{ ...created, ...row }], page: 1, pageSize: 10, totalCount: 1 }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return {
        el: fixture.nativeElement as HTMLElement,
        texts: [...(fixture.nativeElement as HTMLElement).querySelectorAll('.changes li')].map(
          (li) =>
            [...li.querySelectorAll('strong, .muted > app-sentence')].map((p) =>
              p.textContent!.trim(),
            ),
        ),
      };
    }

    it('leaves out what the system fills in and what is empty', async () => {
      const { texts } = await lines({
        newValues: {
          Code: 'B1',
          CreatedAt: '2026-11-20T10:00:00Z',
          CreatedBy: `${NIL}1`,
          Version: 3,
          LogoKey: 'files/1',
          Tags: [],
          Domains: '[]',
          Note: '',
          Secret: '***',
        },
      });
      expect(texts).toEqual([['Code', '—', 'B1']]);
    });

    it('says so when nothing is left to show', async () => {
      const { el } = await lines({
        action: 'Update',
        oldValues: { LogoKey: null },
        newValues: { LogoKey: 'files/1' },
        changedColumns: ['LogoKey'],
      });
      expect(el.textContent).toContain('No details to show');
      expect(el.textContent).not.toContain('files/1');
    });

    it('writes dates, yes and no, lists and hidden values as a person would', async () => {
      const values = {
        Opened: '2026-03-10',
        Seen: '2026-03-10T09:30:00.349063+00:00',
        Fine: true,
        Days: [0, 1],
        'Home.City': 'Riyadh',
        Secret: '***',
      };
      const { texts } = await lines({
        action: 'Update',
        oldValues: { Fine: false },
        newValues: values,
        changedColumns: Object.keys(values),
      });
      expect(texts).toEqual([
        ['Opened', '—', '10/03/2026'],
        ['Seen', '—', '10/03/2026 12:30'],
        ['Fine', 'No', 'Yes'],
        ['Days', '—', 'Sunday and Monday'],
        ['Home city', '—', 'Riyadh'],
        ['Secret', 'Changed (value not shown)'],
      ]);
    });

    it('names what an id points at, or says that it is gone or has no name here', async () => {
      const asked: string[][] = [];
      const { texts, el } = await lines(
        {
          newValues: {
            GradeId: `${NIL}1`,
            StageId: `${NIL}2`,
            BranchId: `${NIL}3`,
            Domains: `["${NIL}1","${NIL}2"]`,
            UserId: `${NIL}4`,
            OtherId: `${NIL}5`,
          },
        },
        (() => {
          const source = (ids: readonly string[]) => {
            asked.push([...ids]);
            return of(
              new Map([
                [`${NIL}1`, { nameAr: 'الأول', nameEn: 'First' }],
                [`${NIL}2`, null],
              ]),
            );
          };
          return {
            GradeId: source,
            StageId: source,
            BranchId: source,
            Domains: source,
            UserId: () => throwError(() => new Error('403')),
          };
        })(),
      );
      expect(texts).toEqual([
        ['GradeId', '—', 'First'],
        ['StageId', '—', 'No longer exists'],
        ['BranchId', '—', 'Name not available'],
        ['Domains', '—', 'First and No longer exists'],
        ['UserId', '—', 'Name not available'],
        // Nobody told where to find its name: still no id.
        ['OtherId', '—', 'Name not available'],
      ]);
      // Each name of a list by itself, so that each says its language.
      const list = [...el.querySelectorAll('.changes li')].find((li) =>
        li.textContent!.includes('Domains'),
      )!;
      expect([...list.querySelectorAll('bdi')].map((name) => name.textContent)).toEqual([
        '—',
        'First',
        'No longer exists',
      ]);
      expect(asked).toEqual([[`${NIL}1`, `${NIL}2`, `${NIL}3`]]);
    });
  });
});
