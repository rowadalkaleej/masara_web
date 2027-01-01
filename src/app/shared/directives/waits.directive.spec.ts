import { Platform } from '@angular/cdk/platform';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButton, MatIconButton } from '@angular/material/button';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { WaitsDirective } from './waits.directive';

@Component({
  imports: [MatButton, MatIconButton, WaitsDirective],
  template: `
    <button matButton id="text" type="button" [appWaits]="reading()" (click)="open('text')">
      <span>Open</span>
    </button>
    <button
      matIconButton
      id="icon"
      type="button"
      aria-label="Edit"
      [appWaits]="reading()"
      (click)="open('icon')"
    >
      <span></span>
    </button>
    <button id="plain" type="button" [appWaits]="reading()" (click)="open('plain')">
      <span>Noura</span>
    </button>
    <button
      matButton
      id="own"
      type="button"
      [disabled]="refused()"
      [appWaits]="reading()"
      (click)="open('own')"
    >
      <span>Add</span>
    </button>
    <button
      id="plain-own"
      type="button"
      [disabled]="refused()"
      [appWaits]="reading()"
      (click)="open('plain-own')"
    >
      <span>Sami</span>
    </button>
  `,
})
class Page {
  readonly reading = signal(false);
  readonly refused = signal(false);
  readonly opened: string[] = [];
  open(button: string): void {
    this.opened.push(button);
  }
}

async function openPage(id: string, isPhone = false) {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: { common: { loading: 'Loading…' } } },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
  });
  TestBed.inject(Platform).ANDROID = isPhone;
  const fixture = TestBed.createComponent(Page);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`)!;
  return {
    button,
    opened: fixture.componentInstance.opened,
    read: async (reading: boolean) => {
      fixture.componentInstance.reading.set(reading);
      await fixture.whenStable();
    },
    refuse: async (refused: boolean) => {
      fixture.componentInstance.refused.set(refused);
      await fixture.whenStable();
    },
    description: () =>
      document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent,
  };
}

describe.each([
  ['text', null],
  ['icon', 'Edit'],
  ['plain', null],
])('a button that waits: %s', (id, name) => {
  const open = () => openPage(id);

  it('does nothing while it waits, wherever it is pressed, and keeps the focus and its name', async () => {
    const { button, opened, read, description } = await open();
    button.focus();
    await read(true);
    button.click();
    button.querySelector('span')!.click();
    expect(opened).toEqual([]);
    expect(document.activeElement).toBe(button);
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe(name);
    expect(description()).toBe('Loading…');
  });

  it('works before and after that, without a tooltip', async () => {
    const { button, opened, read, description } = await open();
    button.click();
    await read(true);
    await read(false);
    button.querySelector('span')!.click();
    expect(opened).toEqual([id, id]);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(description()).toBeUndefined();
  });
});

it.each(['text', 'icon', 'plain'])(
  'a page still scrolls from a button that has waited: %s',
  async (id) => {
    const { button, read } = await openPage(id, true);
    await read(true);
    expect(button.style.touchAction).toBe('');
    await read(false);
    expect(button.style.touchAction).toBe('');
  },
);

describe.each(['own', 'plain-own'])('a button that has a `disabled` of its own: %s', (id) => {
  it('stays disabled when it no longer waits, and waits when it is no longer disabled', async () => {
    const { button, opened, read, refuse } = await openPage(id);
    await refuse(true);
    await read(true);
    expect(button.hasAttribute('disabled')).toBe(true);
    await read(false);
    expect(button.hasAttribute('disabled')).toBe(true);

    await read(true);
    await refuse(false);
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(opened).toEqual([]);

    await read(false);
    button.click();
    expect(opened).toEqual([id]);
  });
});
