import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanActivateChildFn, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { openAgain } from './open-again';

let made: string[] = [];

@Component({ selector: 'app-test-home', template: '' })
class Home {
  constructor() {
    made.push('home');
  }
}

@Component({ selector: 'app-test-page', template: '' })
class Page {
  constructor() {
    made.push('page');
  }
}

@Component({ template: '' })
class Other {}

describe('openAgain', () => {
  let router: Router;
  /** Where the guard of the pages sends the person from an address, or true to let them in. */
  let sendsTo: (url: string) => string | true;
  const mayLeave = vi.fn<() => boolean>();

  async function open(url: string): Promise<void> {
    await RouterTestingHarness.create(url);
    made = [];
  }

  beforeEach(() => {
    sendsTo = () => true;
    mayLeave.mockReset().mockReturnValue(true);
    const guard: CanActivateChildFn = (_route, state) => {
      const to = sendsTo(state.url);
      return to === true || TestBed.inject(Router).parseUrl(to);
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            canActivateChild: [guard],
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'home' },
              { path: 'home', component: Home },
              { path: 'page', component: Page, canDeactivate: [() => mayLeave()] },
              { path: 'other', component: Other },
              { path: 'unavailable', component: Other },
              { path: 'no-branch', component: Other },
            ],
          },
        ]),
      ],
    });
    router = TestBed.inject(Router);
  });

  it.each([
    ['/home', 'home'],
    ['/home?view=late', 'home'],
    ['/page?page=2&q=a%20b', 'page'],
  ])('makes %s anew, once, and keeps the address', async (url, page) => {
    await open(url);
    const location = TestBed.inject(Location);
    const added = vi.spyOn(location, 'go');
    await openAgain(router);
    expect(made).toEqual([page]);
    expect(router.url).toBe(url);
    expect(location.path(true)).toBe(url);
    expect(added).not.toHaveBeenCalled();
  });

  it('comes back when a guard sends the person elsewhere on the way', async () => {
    await open('/page?page=2');
    sendsTo = (url) => /^\/(page|no-branch)/.test(url) || '/no-branch';
    await openAgain(router);
    expect(made).toEqual(['page']);
    expect(router.url).toBe('/page?page=2');
  });

  it('asks once about unsaved edits, and stays when the person does', async () => {
    await open('/page');
    mayLeave.mockReturnValue(false);
    await openAgain(router);
    expect(mayLeave).toHaveBeenCalledTimes(1);
    expect(made).toEqual([]);
    expect(router.url).toBe('/page');
  });

  it('does not bring back someone who went to another page meanwhile', async () => {
    await open('/page');
    const opened = openAgain(router);
    await router.navigateByUrl('/other');
    await opened;
    expect(router.url).toBe('/other');
  });
});
