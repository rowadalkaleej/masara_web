import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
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

  it('loads again when it is told to, whatever is on its way', () => {
    const answers: Subject<Record<string, number>>[] = [];
    service.register(() => {
      answers.push(new Subject());
      return answers[answers.length - 1];
    });
    service.refresh(false, 1_000_000);
    service.refresh(true, 1_000_001);
    answers[0].next({ '/a': 1 });
    expect(service.counts().size).toBe(0);
    answers[1].next({ '/a': 0, '/b': 2 });
    expect([...service.counts()]).toEqual([['/b', 2]]);
  });

  it('keeps a count that could not be read again, until it is known', () => {
    service.set({ '/a': 3, '/b': 2 });
    service.set({ '/a': null, '/b': 0, '/c': null });
    expect([...service.counts()]).toEqual([['/a', 3]]);
    service.set({ '/a': 0 });
    expect(service.counts().size).toBe(0);
  });

  it('forgets every count at sign-out', () => {
    service.set({ '/a': 3 });
    service.clear();
    expect(service.counts().size).toBe(0);
  });
});
