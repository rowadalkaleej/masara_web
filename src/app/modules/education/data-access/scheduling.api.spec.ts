import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '@core';
import { Observable } from 'rxjs';
import { SchedulingApi } from './scheduling.api';

describe('SchedulingApi', () => {
  function setUp() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    return { api: TestBed.inject(SchedulingApi), http: TestBed.inject(HttpTestingController) };
  }

  const education = '/api/v1/education/branches/ruh';
  const iep = '/api/v1/iep/branches/ruh';

  it.each<[string, (api: SchedulingApi) => Observable<unknown>, string]>([
    ['calendar settings', (api) => api.calendarSettings('ruh'), `${education}/calendar-settings`],
    ['days off', (api) => api.daysOff('ruh'), `${education}/days-off`],
    ['rooms', (api) => api.rooms('ruh'), `${iep}/rooms`],
    ['a room', (api) => api.room('ruh', 'r1'), `${iep}/rooms/r1`],
    ['absences', (api) => api.absences('ruh'), `${iep}/absences`],
    [
      'the people of a search',
      (api) => api.absencePeople('ruh', 'Noura'),
      `${iep}/absences/teachers?search=Noura&page=1&pageSize=20`,
    ],
    [
      'all the people',
      (api) => api.absencePeople('ruh', ''),
      `${iep}/absences/teachers?page=1&pageSize=20`,
    ],
  ])('reads %s', (_, read, url) => {
    const { api, http } = setUp();
    read(api).subscribe();
    expect(http.expectOne(url).request.method).toBe('GET');
  });

  it.each<[string, (api: SchedulingApi) => Observable<unknown>, string, unknown, string]>([
    [
      'school days',
      (api) => api.setSchoolDays('ruh', ['sunday', 'monday'], 0),
      `${education}/calendar-settings/school-days`,
      { days: ['sunday', 'monday'] },
      '"0"',
    ],
    [
      'the school day length',
      (api) => api.setSchoolDayLength('ruh', 330, 8),
      `${education}/calendar-settings/school-day-length`,
      { minutes: 330 },
      '"8"',
    ],
    [
      'the name of a room',
      (api) => api.renameRoom('ruh', 'r1', 'B', 3),
      `${iep}/rooms/r1`,
      { name: 'B' },
      '"3"',
    ],
  ])('puts %s with the version it is based on', (_, write, url, body, version) => {
    const { api, http } = setUp();
    write(api).subscribe();
    const { request } = http.expectOne(url);
    expect(request.method).toBe('PUT');
    expect(request.body).toEqual(body);
    expect(request.headers.get('If-Match')).toBe(version);
  });

  it('adds, deactivates and activates a room, and removes a day off and an absence', () => {
    const { api, http } = setUp();
    api.addRoom('ruh', 'A').subscribe();
    api.deactivateRoom('ruh', 'r1').subscribe();
    api.activateRoom('ruh', 'r1').subscribe();
    api.removeDayOff('ruh', 'd1').subscribe();
    api.removeAbsence('ruh', 'a1').subscribe();

    const added = http.expectOne(`${iep}/rooms`).request;
    expect([added.method, added.body]).toEqual(['POST', { name: 'A' }]);
    expect(http.expectOne(`${iep}/rooms/r1/deactivate`).request.method).toBe('POST');
    expect(http.expectOne(`${iep}/rooms/r1/activate`).request.method).toBe('POST');
    expect(http.expectOne(`${education}/days-off/d1`).request.method).toBe('DELETE');
    expect(http.expectOne(`${iep}/absences/a1`).request.method).toBe('DELETE');
  });

  it('adds a day off or an absence through the one time-off action', () => {
    const { api, http } = setUp();
    const input = { teacherId: 'u1', startDate: '2027-01-10' };
    api.addTimeOff('ruh', input).subscribe();
    const { request } = http.expectOne('/api/v1/branches/ruh/time-off');
    expect([request.method, request.body]).toEqual(['POST', input]);
  });
});
