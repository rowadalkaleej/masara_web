import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '@core';
import { PublishedReport, ReportRequestsApi } from './report-requests.api';

describe('ReportRequestsApi', () => {
  function open() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    return { api: TestBed.inject(ReportRequestsApi), http: TestBed.inject(HttpTestingController) };
  }

  it('finds the published reports of a student in all IEPs that were activated', () => {
    const { api, http } = open();
    let found: PublishedReport[] | undefined;
    api.publishedReports('s1').subscribe((reports) => (found = reports));
    http.expectOne('/api/v1/iep/students/s1/ieps').flush([
      { id: 'i3', status: 'Draft', startDate: null },
      { id: 'i2', status: 'Active', startDate: '2026-09-01' },
      { id: 'i1', status: 'Completed', startDate: '2026-01-01' },
    ]);
    http.expectOne('/api/v1/iep/ieps/i2/reports').flush([
      { id: 'r4', status: 'Draft' },
      { id: 'r3', status: 'Published' },
      { id: 'r2', status: 'Replaced' },
    ]);
    http.expectOne('/api/v1/iep/ieps/i1/reports').flush([
      { id: 'r1', status: 'Published' },
      { id: 'r0', status: 'Withdrawn' },
    ]);
    expect(found!.map((r) => r.id)).toEqual(['r3', 'r1']);
    http.verify();
  });

  it('has none for a student without such an IEP', () => {
    const { api, http } = open();
    let found: PublishedReport[] | undefined;
    api.publishedReports('s1').subscribe((reports) => (found = reports));
    http.expectOne('/api/v1/iep/students/s1/ieps').flush([]);
    expect(found).toEqual([]);
  });

  it('links a report to a request, and removes it', () => {
    const { api, http } = open();
    api.link('c1', 'r1').subscribe();
    const linked = http.expectOne('/api/v1/conversations/c1/reports');
    expect([linked.request.method, linked.request.body]).toEqual(['POST', { reportId: 'r1' }]);
    api.remove('c1', 'r1').subscribe();
    expect(http.expectOne('/api/v1/conversations/c1/reports/r1/remove').request.method).toBe(
      'POST',
    );
  });
});
