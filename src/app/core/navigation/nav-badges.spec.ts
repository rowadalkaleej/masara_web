import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { NavBadgesService } from './nav-badges';

describe('NavBadgesService', () => {
  let service: NavBadgesService;
  let loads: number;

  beforeEach(() => {
    service = TestBed.inject(NavBadgesService);
    loads = 0;
    service.register(() => {
      loads++;
      return of({ '/a': loads, '/b': 0 });
    });
  });

  it('reloads on refresh only when the counts are a minute old', () => {
    service.refresh(false, 1_000_000);
    expect(loads).toBe(1);
    expect(service.counts().get('/a')).toBe(1);
    expect(service.counts().has('/b')).toBe(false);
    service.refresh(false, 1_010_000);
    expect(loads).toBe(1);
    service.refresh(false, 1_000_001 + NavBadgesService.maxAgeMs);
    expect(loads).toBe(2);
  });

  it('forgets every count at sign-out', () => {
    service.set({ '/a': 3 });
    service.clear();
    expect(service.counts().size).toBe(0);
  });
});
