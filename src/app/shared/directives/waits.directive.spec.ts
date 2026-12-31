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
  `,
})
class Page {
  readonly reading = signal(false);
  readonly opened: string[] = [];
  open(button: string): void {
    this.opened.push(button);
  }
}

describe.each([
  ['text', null],
  ['icon', 'Edit'],
])('a button that waits: %s', (id, name) => {
  async function open() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { common: { loading: 'Loading…' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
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
      description: () =>
        document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent,
    };
  }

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
