import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Type,
  afterNextRender,
  signal,
  viewChild,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, RouterOutlet, provideRouter } from '@angular/router';
import { openAgain } from '@core';
import { expectFocusOn } from '@shared/testing';
import { focusNewPage } from './page-focus';

/** The frame of the app, with a menu that stays when another page opens. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink],
  template: `
    <nav><a routerLink="/students">Menu: students</a></nav>
    <main><router-outlet /></main>
  `,
})
class Frame {
  constructor() {
    focusNewPage();
  }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h1 tabindex="-1">Home</h1>
    <a routerLink="/students">All students</a>
  `,
})
class Home {}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 tabindex="-1">Students</h1>
    <button>Filter</button>
    <p>{{ count() }}</p>
  `,
})
class Students {
  readonly count = signal(1);
}

/** A page whose title comes with what it reads, as that of a record. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (name() !== null) {
      <h1 tabindex="-1">{{ name() }}</h1>
    }
    @if (!isTrying()) {
      <button>Try again</button>
    }
    <a routerLink="/students">All students</a>
  `,
})
class Student {
  readonly name = signal<string | null>(null);
  readonly isTrying = signal(false);
}

/** A page that puts the focus on a part of it. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 tabindex="-1">Board</h1>
    <h2 #part tabindex="-1">Step 1</h2>
  `,
})
class Board {
  private readonly part = viewChild.required<ElementRef<HTMLElement>>('part');

  constructor() {
    afterNextRender(() => this.part().nativeElement.focus());
  }
}

/** A page that says what it is while it loads, and has another title afterwards. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isRead()) {
      <h1 tabindex="-1">Plan of Sara</h1>
    } @else {
      <h1 tabindex="-1">Plan</h1>
    }
  `,
})
class Plan {
  readonly isRead = signal(false);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1 tabindex="-1">The service did not answer</h1>`,
})
class Unavailable {}

const wait = (ms: number) => new Promise<true>((resolve) => setTimeout(() => resolve(true), ms));
const expectTitle = (text: string) =>
  expect(document.querySelector('main h1')?.textContent).toBe(text);

/** What gets the focus from now on. */
function noteFocus(): EventTarget[] {
  const focused: EventTarget[] = [];
  const note = ({ target }: Event) => focused.push(target!);
  document.addEventListener('focusin', note);
  onTestFinished(() => document.removeEventListener('focusin', note));
  return focused;
}

describe('focusNewPage', () => {
  /** With `hasInput` the person has done something since the app opened, as somebody has who opens another page. */
  async function open(url: string, hasInput = true) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', component: Home },
          { path: 'students', component: Students },
          { path: 'students/:id', component: Student },
          { path: 'unavailable', component: Unavailable },
          { path: 'board', component: Board },
          { path: 'plan', component: Plan },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(Frame);
    const router = TestBed.inject(Router);
    const el = fixture.nativeElement as HTMLElement;
    await router.navigateByUrl(url);
    await fixture.whenStable();
    if (hasInput) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    const find = (text: string) =>
      [...el.querySelectorAll<HTMLElement>('h1, h2, a, button, input')].find(
        (e) => e.textContent.trim() === text,
      )!;
    return {
      ...{ el, router, find },
      stable: () => fixture.whenStable(),
      /** Changes the page that is open. */
      change: async <T>(page: Type<T>, change: (page: T) => void) => {
        change(fixture.debugElement.query(By.directive(page)).componentInstance as T);
        await fixture.whenStable();
      },
      /** Presses it with the keyboard, which leaves the focus on it. */
      press: async (text: string) => {
        find(text).focus();
        find(text).click();
        await fixture.whenStable();
      },
    };
  }

  it('gives the focus to the title of the page that a link opens', async () => {
    const { press } = await open('/home');
    await press('All students');
    expectFocusOn('Students');
  });

  it('gives it to nobody when the app opens', async () => {
    await open('/students');
    expect(document.activeElement).toBe(document.body);
  });

  it('gives it to nobody when the app itself goes on to another page before anybody did something', async () => {
    const { router, stable } = await open('/students/unknown', false);
    await router.navigateByUrl('/students');
    await stable();
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves it where it is when only the query changes', async () => {
    const { press, router, find, stable } = await open('/home');
    await press('All students');
    find('Filter').focus();
    await router.navigateByUrl('/students?search=a');
    await stable();
    expectFocusOn('Filter');
  });

  describe('when the title comes later', () => {
    async function openStudent() {
      const page = await open('/students');
      page.find('Menu: students').focus();
      await page.router.navigateByUrl('/students/1');
      await page.stable();
      return page;
    }

    it('gives the focus to it once it is there', async () => {
      const { change } = await openStudent();
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
    });

    it('waits until it says something', async () => {
      const { change } = await openStudent();
      await change(Student, (page) => page.name.set(''));
      expectFocusOn('Menu: students');
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
    });

    it('leaves alone who went to a button meanwhile', async () => {
      const { change, find } = await openStudent();
      find('Try again').focus();
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Try again');
    });

    it('leaves alone who pressed on a text meanwhile', async () => {
      const { change, find, el } = await openStudent();
      find('Menu: students').blur();
      el.querySelector('main')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await change(Student, (page) => page.name.set('Sara'));
      expect(document.activeElement).toBe(document.body);
    });

    it('gives it to the title of the page after, when they went on before', async () => {
      const { press } = await openStudent();
      await press('All students');
      expectFocusOn('Students');
    });
  });

  describe('when the title comes after somebody has scrolled', () => {
    /** Opens a page whose title comes after `input`, and answers how that gets the focus. */
    async function titleAfter(input?: Event) {
      const { router, stable, change } = await open('/students');
      await router.navigateByUrl('/students/1');
      await stable();
      if (input) document.body.dispatchEvent(input);
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      onTestFinished(() => focus.mockRestore());
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
      return focus.mock.lastCall![0];
    }
    const key = (name: string) => new KeyboardEvent('keydown', { key: name, bubbles: true });

    const scrolls: [string, () => Event][] = [
      ['the wheel', () => new Event('wheel', { bubbles: true })],
    ];
    for (const name of ['PageDown', 'PageUp', 'End', 'Home', ' ', 'ArrowDown', 'ArrowUp']) {
      scrolls.push([name, () => key(name)]);
    }

    it.each(scrolls)(
      'gives the focus to it and leaves the page where it is: %s',
      async (_, input) => {
        expect(await titleAfter(input())).toEqual({ preventScroll: true });
      },
    );

    it.each([
      ['nothing', undefined],
      ['another key', key('Shift')],
    ])('shows it to who did not: %s', async (_, input) => {
      expect(await titleAfter(input)).toEqual({ preventScroll: false });
    });
  });

  describe('when what has the focus goes away with "Try again"', () => {
    it('gives it to the title that then comes, on a page that had none', async () => {
      const { change, find } = await open('/students/1');
      find('Try again').focus();
      await change(Student, (page) => page.isTrying.set(true));
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
    });

    it('does so too when the page had another title while it had failed', async () => {
      const { change, find } = await open('/students/1');
      await change(Student, (page) => page.name.set('Students'));
      find('Try again').focus();
      await change(Student, (page) => {
        page.name.set(null);
        page.isTrying.set(true);
      });
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
    });

    it('leaves it to the page while the title stays', async () => {
      const { change, find } = await open('/students/1');
      await change(Student, (page) => page.name.set('Sara'));
      find('Try again').focus();
      await change(Student, (page) => page.isTrying.set(true));
      expect(document.activeElement).toBe(document.body);
    });

    it('leaves alone who pressed on the page meanwhile', async () => {
      const { change, find, el } = await open('/students/1');
      find('Try again').focus();
      await change(Student, (page) => page.isTrying.set(true));
      el.querySelector('main')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await change(Student, (page) => page.name.set('Sara'));
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('lets Tab go on from the title, also when the page changes in that moment', async () => {
    const { press, change, find } = await open('/students/1');
    await press('All students');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
    find('Students').dispatchEvent(tab);
    find('Students').blur();
    await change(Students, (page) => page.count.set(2));
    expect(document.activeElement).toBe(document.body);
  });

  describe('the place on the page', () => {
    /** How far the page is scrolled down. */
    const place = () => document.documentElement.scrollTop;
    const scroll = () => (document.documentElement.scrollTop = 450);
    afterEach(() => (document.documentElement.scrollTop = 0));

    it('is the top of a page that opens', async () => {
      const { press } = await open('/home');
      scroll();
      await press('All students');
      expect(place()).toBe(0);
    });

    it('is left to the browser after "Back", which knows where it was', async () => {
      const { press, stable, router } = await open('/home');
      router.setUpLocationChangeListener();
      await press('All students');
      scroll();
      TestBed.inject(Location).back();
      await vi.waitFor(() => expect(router.url).toBe('/home'));
      await stable();
      expectFocusOn('Home');
      expect(place()).toBe(450);
    });

    it.each([
      ['only the query changes', '/students?search=a', {}],
      ['the address is replaced', '/students/1', { replaceUrl: true }],
    ])('stays when %s', async (_, url, extras) => {
      const { router, stable } = await open('/students');
      scroll();
      await router.navigateByUrl(url, extras);
      await stable();
      expect(place()).toBe(450);
    });

    it('stays when the same page is opened again', async () => {
      const { router, stable } = await open('/students');
      scroll();
      await openAgain(router);
      await stable();
      expect(place()).toBe(450);
    });
  });

  it('leaves it to a page that puts it somewhere itself, and does not have the title read before', async () => {
    const { router, stable, find } = await open('/home');
    const focused = noteFocus();
    await router.navigateByUrl('/board');
    await stable();
    expectFocusOn('Step 1');
    expect(focused).toEqual([find('Step 1')]);
  });

  it('gives it to the title that takes the place of the first one', async () => {
    const { router, stable, change } = await open('/home');
    await router.navigateByUrl('/plan');
    await stable();
    expectFocusOn('Plan');
    await change(Plan, (page) => page.isRead.set(true));
    expectFocusOn('Plan of Sara');
  });

  it('leaves it in a dialog that is still open, and gives it to the title once that is gone', async () => {
    const { router, stable } = await open('/home');
    const overlay = document.createElement('div');
    overlay.className = 'cdk-overlay-container';
    const link = overlay.appendChild(document.createElement('button'));
    link.textContent = 'To the students';
    document.body.append(overlay);
    onTestFinished(() => overlay.remove());
    link.focus();
    await router.navigateByUrl('/students');
    await stable();
    expectFocusOn('To the students');
    link.remove();
    await stable();
    expectFocusOn('Students');
  });

  describe('when a page gets another address in place of its own', () => {
    it('leaves the focus on the page that stays, also when its title is another one then', async () => {
      const { router, change, find } = await open('/students/new');
      await change(Student, (page) => page.name.set('New student'));
      find('Try again').focus();
      await router.navigateByUrl('/students/1', { replaceUrl: true });
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Try again');
    });

    it('gives it to the title of the page when what had it is gone', async () => {
      const { router, stable, find } = await open('/students/1');
      find('Try again').focus();
      await router.navigateByUrl('/students', { replaceUrl: true });
      await stable();
      expectFocusOn('Students');
    });

    it('gives it to the title when it was in the menu, because then another page took its place', async () => {
      const { router, stable, find } = await open('/home');
      find('Menu: students').focus();
      await router.navigateByUrl('/students', { replaceUrl: true });
      await stable();
      expectFocusOn('Students');
    });
  });

  describe('when a page is opened again at the same address, as after a change of the branch', () => {
    async function openAgainFrom(text: string) {
      const { router, stable, find } = await open('/students');
      find(text).focus();
      await openAgain(router);
      await stable();
    }

    it('leaves the focus on what is still there', async () => {
      await openAgainFrom('Menu: students');
      expectFocusOn('Menu: students');
    });

    it('gives it to the title when what had it is gone', async () => {
      await openAgainFrom('Filter');
      expectFocusOn('Students');
    });

    it.each(['Filter', 'Students'])(
      'never gives it to the page that it only passes through, from "%s"',
      async (text) => {
        const { router, stable, find } = await open('/students');
        find(text).focus();
        const focused = noteFocus();
        // The guards of the page can take a while, and the one in between is drawn meanwhile.
        router.resetConfig(
          router.config.map((route) =>
            route.path === 'students' ? { ...route, canActivate: [() => wait(50)] } : route,
          ),
        );
        const isOpened = openAgain(router);
        await vi.waitFor(() => expectTitle('The service did not answer'), { interval: 1 });
        await wait(10);
        expect(document.activeElement).toBe(document.body);
        await isOpened;
        await stable();
        expect(focused).toEqual([find('Students')]);
      },
    );

    it('gives it to the title of that page when it stays there, as the service does not answer', async () => {
      const { router, stable, find } = await open('/students');
      find('Filter').focus();
      router.resetConfig(
        router.config.map((route) =>
          route.path === 'students'
            ? {
                ...route,
                canActivate: [
                  () => wait(20).then(() => router.parseUrl('/unavailable?of=students')),
                ],
              }
            : route,
        ),
      );
      await openAgain(router);
      await stable();
      expectFocusOn('The service did not answer');
    });

    it('goes on as before when somebody stays on the page, to keep what they typed', async () => {
      const { router, stable, find, change } = await open('/students/1');
      router.config.find(({ path }) => path === 'students/:id')!.canDeactivate = [() => false];
      find('Try again').focus();
      await openAgain(router);
      await stable();
      await change(Student, (page) => page.isTrying.set(true));
      await change(Student, (page) => page.name.set('Sara'));
      expectFocusOn('Sara');
    });
  });

  describe('when the same page shows something else at another address', () => {
    async function openNext(name: string) {
      const page = await open('/students/1');
      await page.change(Student, (p) => p.name.set('Sara'));
      page.find('Try again').focus();
      await page.router.navigateByUrl('/students/2');
      await page.stable();
      await page.change(Student, (p) => p.name.set(name));
      return page;
    }

    it('leaves the focus where it is while the title is the same', async () => {
      await openNext('Sara');
      expectFocusOn('Try again');
    });

    it('gives it to the title once that is another one', async () => {
      await openNext('Omar');
      expectFocusOn('Omar');
    });

    it('does the same after "Back"', async () => {
      const { router, change, find } = await openNext('Omar');
      router.setUpLocationChangeListener();
      find('Try again').focus();
      TestBed.inject(Location).back();
      await vi.waitFor(() => expect(router.url).toBe('/students/1'));
      await change(Student, (p) => p.name.set('Sara'));
      expectFocusOn('Sara');
    });
  });
});
