import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTheme } from '@core';
import { focusPressed } from './pressed-focus';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label>Name <input id="name" /></label>
    <button id="edit" (click)="hadFocus.set(isFocused($event))"><span id="icon"></span>Edit</button>
    <a id="link" href="#students">Students</a>
    <label id="label"><input id="box" type="checkbox" />Active</label>
    <p id="text">Text</p>
    <form (submit)="$event.preventDefault()">
      <input id="email" />
      <button id="save">Save</button>
    </form>
  `,
})
class Page {
  readonly hadFocus = signal(false);
  constructor() {
    focusPressed();
  }
  protected isFocused({ currentTarget }: Event): boolean {
    return document.activeElement === currentTarget;
  }
}

/** A click in the DOM of these tests gives no focus, as in Safari. */
describe('focusPressed', () => {
  let fixture: ComponentFixture<Page>;
  const at = (id: string) => document.getElementById(id)!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTheme()] });
    fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement as HTMLElement);
  });
  afterEach(() => fixture.destroy());

  it('gives a button the focus before it does its work, also with a click on its icon', () => {
    at('icon').click();
    expect(document.activeElement).toBe(at('edit'));
    expect(fixture.componentInstance.hadFocus()).toBe(true);
  });

  it('gives it to a link and to a check box whose label is pressed', () => {
    at('link').click();
    expect(document.activeElement).toBe(at('link'));
    at('label').click();
    expect(document.activeElement).toBe(at('box'));
  });

  it('takes it from nobody who presses on a text', () => {
    at('name').focus();
    at('text').click();
    expect(document.activeElement).toBe(at('name'));
  });

  const key = (type: string, name: string, on: string) =>
    at(on).dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true }));

  it('leaves it in a field that sends its form with Enter, for which the browser clicks on the button', () => {
    at('email').focus();
    key('keydown', 'Enter', 'email');
    at('save').click();
    expect(document.activeElement).toBe(at('email'));
  });

  it('gives it to the button that a screen reader presses, whose click looks the same, also after an Enter', () => {
    at('email').focus();
    at('save').click();
    expect(document.activeElement).toBe(at('save'));

    at('email').focus();
    key('keydown', 'Enter', 'email');
    key('keyup', 'Enter', 'email');
    at('save').click();
    expect(document.activeElement).toBe(at('save'));
  });
});
