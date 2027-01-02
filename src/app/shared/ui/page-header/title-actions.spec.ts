import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { expectFocusNotNowOn, expectFocusWaitsOn, whyNot } from '../../testing';
import { PageHeader } from './page-header';
import { TitleActions } from './title-actions';
import { BarAction } from './title-menu';

@Component({ template: '<button>Yes</button>' })
class Question {}

@Component({
  imports: [PageHeader, TitleActions],
  template: `
    <app-page-header title="A diagnosis">
      <app-title-actions actions [inBar]="actions()" />
    </app-page-header>
    <button id="elsewhere">Elsewhere</button>
  `,
})
class InHeader {
  readonly actions = signal<readonly BarAction[]>([]);
}

/** A wide screen, or a phone that can be turned. */
function configure(isPhone = false) {
  const width = new BehaviorSubject({ matches: isPhone });
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideRouter([]),
      provideTheme(),
      {
        provide: BreakpointObserver,
        useValue: {
          observe: (query: string) => (query === '(max-width: 639.98px)' ? width : EMPTY),
        },
      },
    ],
  });
  return width;
}

/** The buttons of a title bar on a wide screen, or on a phone that can be turned. */
async function open(inputs: Record<string, unknown>, { isPhone = false } = {}) {
  const width = configure(isPhone);
  const fixture = TestBed.createComponent(TitleActions);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const textsOf = (elements: Iterable<Element>) =>
    [...elements].map((e) => e.textContent!.trim().replace(/\s+/g, ' '));
  const more = () => el.querySelector<HTMLElement>('[aria-haspopup=menu]');
  return {
    ...{ fixture, el, width, more },
    inBar: () => textsOf(el.querySelectorAll('a, button')),
    /** Opens the menu "More". */
    inMore: async () => {
      more()!.click();
      await fixture.whenStable();
      return textsOf(document.querySelectorAll('[mat-menu-item]'));
    },
    /** With the key Escape. */
    closeMenu: async () => {
      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      Object.defineProperty(escape, 'keyCode', { value: 27 });
      document.activeElement!.dispatchEvent(escape);
      await fixture.whenStable();
    },
    /** From the open menu. */
    choose: async (text: string) => {
      itemOf(text).click();
      await fixture.whenStable();
    },
  };
}

/** In the open menu. */
const itemOf = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')].find(
    (item) => item.textContent!.trim() === text,
  )!;

const print = { key: 'print', labelKey: 'Print', icon: 'print', link: '/print' };
const close = { key: 'close', labelKey: 'Close', run: () => undefined };
const edit = { key: 'edit', labelKey: 'Edit', isMain: true, run: () => undefined };

describe('the actions of a title bar', () => {
  it('are buttons and links in their order, and the main one is filled', async () => {
    const pressed = vi.fn();
    const { el, inBar } = await open({ inBar: [print, close, { ...edit, run: pressed }] });
    expect(inBar()).toEqual(['Print', 'Close', 'Edit']);
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/print');
    const [quiet, main] = el.querySelectorAll('button');
    expect(quiet.classList).toContain('mat-mdc-outlined-button');
    expect(main.classList).toContain('mat-mdc-unelevated-button');
    main.click();
    expect(pressed).toHaveBeenCalledOnce();
  });

  it('leave the main one beside "More" on a phone, which has the others in their order', async () => {
    const { fixture, width, inBar, inMore, closeMenu } = await open(
      { inBar: [print, close, edit] },
      { isPhone: true },
    );
    expect(inBar()).toEqual(['Edit', 'common.more']);
    expect(await inMore()).toEqual(['Print', 'Close']);
    await closeMenu();

    // The phone is turned.
    width.next({ matches: false });
    await fixture.whenStable();
    expect(inBar()).toEqual(['Print', 'Close', 'Edit']);
  });

  it('leave the first one there when none is the main one, and need no menu for one alone', async () => {
    const { fixture, inBar, inMore } = await open({ inBar: [print, close] }, { isPhone: true });
    expect(inBar()).toEqual(['Print', 'common.more']);
    expect(await inMore()).toEqual(['Close']);

    fixture.componentRef.setInput('inBar', [close]);
    await fixture.whenStable();
    expect(inBar()).toEqual(['Close']);
    fixture.componentRef.setInput('inBar', []);
    await fixture.whenStable();
    expect(inBar()).toEqual([]);
  });

  it('leave the one there that the page names, whatever its place is', async () => {
    const { inBar, inMore } = await open(
      { inBar: [print, close, edit], stays: 'close' },
      { isPhone: true },
    );
    expect(inBar()).toEqual(['Close', 'common.more']);
    expect(await inMore()).toEqual(['Print', 'Edit']);
  });

  it('stay side by side on a phone while they are so few that they have room', async () => {
    const { fixture, inBar } = await open(
      { inBar: [print, close], roomOnPhone: 2 },
      { isPhone: true },
    );
    expect(inBar()).toEqual(['Print', 'Close']);

    // There is no room for two and the menu.
    fixture.componentRef.setInput('inMenu', [edit]);
    await fixture.whenStable();
    expect(inBar()).toEqual(['Print', 'common.more']);
    fixture.componentRef.setInput('inMenu', []);
    fixture.componentRef.setInput('inBar', [print, close, edit]);
    await fixture.whenStable();
    expect(inBar()).toEqual(['Edit', 'common.more']);
  });

  it('have "More" focused before what was chosen in it runs, so that a dialog gives the focus back there', async () => {
    let focused: Element | null = null;
    const run = () => (focused = document.activeElement);
    const page = await open({ inBar: [print, { ...close, run }] }, { isPhone: true });
    await page.inMore();
    await page.choose('Close');
    expect(focused).toBe(page.more());
  });

  it('take the focus of "More" when what was chosen in it leaves nothing there', async () => {
    const { fixture, el, more } = await open({ inBar: [print, close] }, { isPhone: true });
    more()!.focus();
    fixture.componentRef.setInput('inBar', [print]);
    await fixture.whenStable();
    expect(more()).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('.print'));
  });

  it('give the focus to "More" when the button that had it moves into the menu', async () => {
    const back = { key: 'view', labelKey: 'Back', run: () => undefined };
    const { fixture, el, more } = await open({ inBar: [back] }, { isPhone: true });
    el.querySelector('button')!.focus();
    fixture.componentRef.setInput('inBar', [back, edit]);
    await fixture.whenStable();
    expect(document.activeElement).toBe(more());
  });

  it('take the focus from an open menu when nothing is left for it', async () => {
    const { fixture, el, more, inMore } = await open({ inBar: [print, close] }, { isPhone: true });
    await inMore();
    itemOf('Close').focus();
    fixture.componentRef.setInput('inBar', [print]);
    await fixture.whenStable();
    expect(more()).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('.print'));
  });

  it('stay in an open menu until it is closed, also when they have room again', async () => {
    const page = await open({ inBar: [print, close, edit], roomOnPhone: 2 }, { isPhone: true });
    await page.inMore();
    itemOf('Close').focus();
    page.fixture.componentRef.setInput('inBar', [print, close]);
    await page.fixture.whenStable();
    expect(page.inBar()).toEqual(['Print', 'common.more']);
    expect(document.activeElement).toBe(itemOf('Close'));

    await page.closeMenu();
    expect(page.inBar()).toEqual(['Print', 'Close']);
    expect(document.activeElement).toBe(page.el.querySelector('.close'));
  });

  it('stay in an open menu while the phone is turned, and take the focus after it', async () => {
    const page = await open({ inBar: [print, close, edit] }, { isPhone: true });
    await page.inMore();
    itemOf('Close').focus();
    page.width.next({ matches: false });
    await page.fixture.whenStable();
    expect(page.inBar()).toEqual(['Edit', 'common.more']);
    expect(document.activeElement).toBe(itemOf('Close'));

    await page.closeMenu();
    expect(page.inBar()).toEqual(['Print', 'Close', 'Edit']);
    expect(document.activeElement).toBe(page.el.querySelector('.close'));
  });

  it('leave the focus on the button of a menu that is closed before it is drawn', async () => {
    const page = await open({ inBar: [print, edit], inMenu: [close] }, { isPhone: true });
    const button = page.more()!;
    button.focus();
    button.click();
    page.width.next({ matches: false });
    await page.closeMenu();
    await vi.waitFor(() => expect(document.querySelector('[mat-menu-item]')).toBeNull());
    await page.fixture.whenStable();
    expect(page.more()).toBe(button);
    expect(document.activeElement).toBe(button);
  });

  it.each([
    ['its own button', { isPhone: true, after: '.close' }],
    ['"More"', { isPhone: false, after: '[aria-haspopup=menu]' }],
  ])('have %s focused after a dialog when the phone was turned', async (_, { isPhone, after }) => {
    let dialog!: MatDialogRef<Question>;
    const run = () => (dialog = TestBed.inject(MatDialog).open(Question));
    const page = await open({ inBar: [print, { ...close, run }, edit] }, { isPhone });
    if (isPhone) {
      await page.inMore();
      // As with a finger: not every browser gives the focus to what is pressed.
      await page.choose('Close');
    } else {
      const button = page.el.querySelector<HTMLElement>('.close')!;
      button.focus();
      button.click();
    }
    await vi.waitFor(() => expect(document.activeElement!.textContent).toBe('Yes'));
    page.width.next({ matches: !isPhone });
    await page.fixture.whenStable();
    expect(document.activeElement!.textContent).toBe('Yes');

    dialog.close();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    expect(document.activeElement).toBe(page.el.querySelector(after));
  });

  it('keep the focus in an open menu whose focused one goes away', async () => {
    const page = await open({ inBar: [print, close, edit] }, { isPhone: true });
    await page.inMore();
    itemOf('Close').focus();
    page.fixture.componentRef.setInput('inBar', [print, edit]);
    await page.fixture.whenStable();
    expect(document.activeElement).toBe(itemOf('Print'));
  });

  it('give the focus to the main one when the button that had it goes away', async () => {
    const { fixture, el } = await open({ inBar: [print, close, edit] });
    el.querySelector<HTMLElement>('.close')!.focus();
    fixture.componentRef.setInput('inBar', [print, edit]);
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('.edit'));
  });

  describe('when none is left', () => {
    async function openPage() {
      configure();
      const fixture = TestBed.createComponent(InHeader);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      const show = async (actions: readonly BarAction[]) => {
        fixture.componentInstance.actions.set(actions);
        await fixture.whenStable();
      };
      return { el, show, title: el.querySelector('h1')! };
    }

    it('give the focus to the title of the page', async () => {
      const { el, show, title } = await openPage();
      await show([close]);
      el.querySelector<HTMLElement>('.close')!.focus();
      await show([]);
      expect(document.activeElement).toBe(title);
      // Only a script gets there.
      expect(title.tabIndex).toBe(-1);

      // Whoever is at the title stays there.
      await show([close]);
      expect(document.activeElement).toBe(title);
    });

    it('leave the focus alone of who is elsewhere, and of who has just opened the page', async () => {
      const { el, show } = await openPage();
      expect(document.activeElement).toBe(document.body);
      await show([close]);
      await show([]);
      expect(document.activeElement).toBe(document.body);

      await show([close]);
      el.querySelector<HTMLElement>('.close')!.focus();
      const elsewhere = el.querySelector<HTMLElement>('#elsewhere')!;
      elsewhere.focus();
      await show([]);
      expect(document.activeElement).toBe(elsewhere);
    });
  });

  it('leave the focus alone when somebody pressed another place of the page since', async () => {
    const { fixture, el } = await open({ inBar: [print, close, edit] });
    el.querySelector<HTMLElement>('.close')!.focus();
    el.querySelector<HTMLElement>('.close')!.blur();
    document.body.click();
    fixture.componentRef.setInput('inBar', [print, edit]);
    await fixture.whenStable();
    expect(document.activeElement).toBe(document.body);
  });

  it('leave the focus alone when somebody is elsewhere on the page', async () => {
    const { fixture, more } = await open({ inBar: [print, close] }, { isPhone: true });
    fixture.componentRef.setInput('inBar', [print]);
    await fixture.whenStable();
    expect(more()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('say why one cannot be used yet, in the bar and in the menu', async () => {
    const run = vi.fn();
    const notNow = 'Nothing to read yet';
    const { el, more, inMore } = await open(
      {
        inBar: [
          { ...close, notNow, run },
          { ...edit, notNow, run },
        ],
      },
      { isPhone: true },
    );
    const button = el.querySelector<HTMLButtonElement>('.edit')!;
    button.focus();
    expectFocusNotNowOn('Edit', notNow);
    button.click();
    expect(run).not.toHaveBeenCalled();
    expect((more() as HTMLButtonElement).disabled).toBe(false);
    expect(await inMore()).toEqual(['Close']);
    expectFocusNotNowOn('Close', notNow);
    itemOf('Close').click();
    expect(run).not.toHaveBeenCalled();
    expectFocusNotNowOn('Close', notNow);
  });

  it('can wait in the bar, where the button keeps the focus, and in the menu', async () => {
    const run = vi.fn();
    const waiting = [
      { ...close, run },
      { ...edit, run },
    ];
    const { fixture, el, inMore } = await open({ inBar: waiting }, { isPhone: true });
    const button = el.querySelector<HTMLButtonElement>('.edit')!;
    button.focus();
    fixture.componentRef.setInput(
      'inBar',
      waiting.map((action) => ({ ...action, waits: true })),
    );
    await fixture.whenStable();
    expectFocusWaitsOn('Edit');
    button.click();
    expect(run).not.toHaveBeenCalled();
    expect(await inMore()).toEqual(['Close']);
    expectFocusWaitsOn('Close');
    itemOf('Close').click();
    expect(run).not.toHaveBeenCalled();
  });

  it('that find no room lead the menu, before what is always in it', async () => {
    const photo = { key: 'photo', labelKey: 'Photo', run: () => undefined };
    const page = await open({ inBar: [print, close, edit], room: 2, inMenu: [photo] });
    expect(page.inBar()).toEqual(['Print', 'Close', 'common.more']);
    expect(await page.inMore()).toEqual(['Edit', 'Photo']);
  });

  it('call the menu by the name of what is always in it, and "More" with what finds no room', async () => {
    const page = await open({ inBar: [print, close], inMenu: [edit], inMenuLabelKey: 'Change' });
    expect(page.inBar()).toEqual(['Print', 'Close', 'Change']);
    page.width.next({ matches: true });
    await page.fixture.whenStable();
    expect(page.inBar()).toEqual(['Print', 'common.more']);
  });

  it('can have a menu of their own in the menu', async () => {
    let focused: Element | null = null;
    const stays = vi.fn();
    const page = await open({
      inBar: [print],
      inMenu: [
        {
          ...{ key: 'status', labelKey: 'Status' },
          submenu: [
            { key: 'active', labelKey: 'Active', notNow: 'It is that now', run: stays },
            { key: 'left', labelKey: 'Left', run: () => (focused = document.activeElement) },
          ],
        },
      ],
    });
    expect(await page.inMore()).toEqual(['Status']);
    await page.choose('Status');
    const statuses = [...document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]')].slice(1);
    expect(statuses.map((s) => [s.textContent!.trim(), whyNot(s)])).toEqual([
      ['Active', 'It is that now'],
      ['Left', null],
    ]);
    await page.choose('Active');
    expect(stays).not.toHaveBeenCalled();
    expect(itemOf('Left')).toBeDefined();
    await page.choose('Left');
    expect(focused).toBe(page.more());
  });
});
