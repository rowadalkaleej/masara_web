import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MenuFocusDirective } from './menu-focus.directive';

@Component({
  imports: [MatMenu, MatMenuItem, MatMenuTrigger, MenuFocusDirective],
  template: `
    <button id="opens" type="button" #trigger="matMenuTrigger" [matMenuTriggerFor]="menu">
      More
    </button>
    <mat-menu #menu="matMenu">
      <button mat-menu-item id="parent" type="button" [matMenuTriggerFor]="inner">Status</button>
    </mat-menu>
    <mat-menu #inner="matMenu"><button mat-menu-item type="button">Closed</button></mat-menu>
  `,
})
class Page {
  readonly trigger = viewChild.required<MatMenuTrigger>('trigger');
}

const byId = (id: string) => document.getElementById(id)!;

const press = (key: string, keyCode: number) =>
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key, keyCode, bubbles: true }),
  );

async function openPage() {
  // The arrows go by the direction of the page, which a test in another file can have left as it was for Arabic.
  document.documentElement.dir = 'ltr';
  TestBed.configureTestingModule({
    providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
  });
  const fixture = TestBed.createComponent(Page);
  document.body.append(fixture.nativeElement);
  await fixture.whenStable();
  return fixture;
}

describe('a menu that is closed before it is drawn', () => {
  it('leaves the focus on its button', async () => {
    const fixture = await openPage();
    byId('opens').focus();
    byId('opens').click();
    press('Escape', 27);
    await fixture.whenStable();
    expect(document.activeElement).toBe(byId('opens'));
  });

  it('leaves the focus on the entry that opened it, for a menu inside a menu', async () => {
    const fixture = await openPage();
    byId('opens').click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(byId('parent'));
    press('ArrowRight', 39);
    press('ArrowLeft', 37);
    await fixture.whenStable();
    expect(document.activeElement).toBe(byId('parent'));
  });

  it('leaves the focus on the button when the menu around it closes too', async () => {
    const fixture = await openPage();
    byId('opens').click();
    await fixture.whenStable();
    press('ArrowRight', 39);
    fixture.componentInstance.trigger().closeMenu();
    await fixture.whenStable();
    expect(document.activeElement).toBe(byId('opens'));
  });
});
