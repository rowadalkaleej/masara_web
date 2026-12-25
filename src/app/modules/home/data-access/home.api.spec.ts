import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, AuthService, BranchContextService } from '@core';
import { HomeApi } from './home.api';
import { HomeData } from './models';

const UNCOVERED = '/api/v1/diagnosis/care-team/uncovered';
const line = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'طالب',
    fullNameEn: 'Student',
    status: 'Active',
    branchId: 'b1',
  },
  missingCount: 2,
};

describe('the parts of the staff home', () => {
  function setUp(...systemKeys: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: { hasPermission: () => false } },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [
        {
          id: 'b1',
          code: 'b1',
          nameAr: '',
          nameEn: '',
          isActive: true,
          roles: systemKeys.map((systemKey) => ({
            id: systemKey,
            nameAr: '',
            nameEn: '',
            systemKey,
          })),
        },
      ],
      activeBranchId: 'b1',
    });
    const http = TestBed.inject(HttpTestingController);
    let data: HomeData | undefined;
    TestBed.inject(HomeApi)
      .staff()
      .subscribe((d) => (data = d));
    http.expectOne('/api/v1/students/home').flush(null);
    http.expectOne('/api/v1/education/home').flush(null);
    return { http, data: () => data };
  }

  it('have the care teams that miss a required specialization, for a Branch Manager', () => {
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush([line]);
    expect(data()!.uncoveredCareTeams).toEqual([line]);
  });

  it('do not ask for the care teams for anyone else', () => {
    const { http, data } = setUp('teacher');
    http.expectNone(UNCOVERED);
    expect(data()!.uncoveredCareTeams).toEqual([]);
  });

  it('show without the care teams when those could not be read', () => {
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(data()!.uncoveredCareTeams).toEqual([]);
  });
});
