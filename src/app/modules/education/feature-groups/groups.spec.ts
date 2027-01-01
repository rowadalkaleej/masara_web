import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  provideHttp,
  provideTheme,
} from '@core';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { GroupsList } from './groups';
import { whyNot } from '@shared/testing';

const named = (id: string, name: string) => ({ id, code: id, nameAr: name, nameEn: name });
const year = { ...named('y1', 'Year one'), status: 'Active' };
const group = {
  ...named('g1', 'Group one'),
  academicYearId: 'y1',
  programId: null,
  gradeId: null,
  stageId: null,
  status: 'Active',
  capacity: 10,
};

describe('GroupsList', () => {
  async function open(groups = [group]) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES },
        {
          provide: AuthService,
          useValue: { accessToken: () => null, hasPermission: () => true },
        },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [{ ...named('b1', 'Riyadh'), isActive: true, roles: [] }],
      activeBranchId: 'b1',
    });
    const fixture = TestBed.createComponent(GroupsList);
    const http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const years = (r: TestRequest) => r.request.url.endsWith('/academic-years');
    /** The groups are there; the years are answered by `answer`. */
    const settle = async (answer: (request: TestRequest) => void) => {
      for (let i = 0; i < 2; i++) {
        await new Promise((resolve) => setTimeout(resolve, 260));
        http
          .match(() => true)
          .forEach((r) => {
            if (years(r)) answer(r);
            else if (r.request.url.endsWith('/groups'))
              r.flush({ items: groups, page: 1, pageSize: 20, totalCount: groups.length });
            else r.flush([]);
          });
        await fixture.whenStable();
      }
    };
    const copy = () =>
      [...el.querySelectorAll('button')].find((b) =>
        b.textContent.includes('education.groups.copy'),
      );
    return { el, settle, copy, row: () => el.querySelector('tbody tr')!.textContent };
  }

  it('does not say that a group has no year when the years could not be read, and offers no copy', async () => {
    const { el, settle, row, copy } = await open();
    await settle((r) => r.flush(null, { status: 503, statusText: 'Unavailable' }));
    expect(row()).toContain('Group one');
    expect(row()).toContain('audit.nameUnavailable');
    expect(copy()).toBeUndefined();

    el.querySelector<HTMLElement>('button[aria-label="common.retry"]')!.click();
    await settle((r) => r.flush([year]));
    expect(row()).toContain('Year one');
    expect(whyNot(copy()!)).toBeNull();
  });

  it('says at "Copy" that it still loads, and then that there is no group to copy', async () => {
    const { settle, copy } = await open([]);
    copy()!.focus();
    expect(whyNot(copy()!)).toBe('common.loading');
    await settle((r) => r.flush([year]));
    expect(document.activeElement).toBe(copy());
    expect(whyNot(copy()!)).toBe('education.groups.noneToCopy');
  });
});
