import { ApplicationRef, ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { focusMover, returnTo } from './focus';

@Component({
  selector: 'app-test-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button">Go</button><input />`,
})
class Host {
  readonly moveFocus = focusMover();
}

describe('focusMover', () => {
  it('moves the focus once the next render is done', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.moveFocus((host) => host.querySelector('button'));
    await fixture.whenStable();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('button'));
  });

  it('does nothing once the component is gone', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.destroy();
    const find = vi.fn();
    expect(() => fixture.componentInstance.moveFocus(find)).not.toThrow();
    expect(find).not.toHaveBeenCalled();
  });
});

describe('returnTo', () => {
  it('gives the focus back to a control that lost it, and leaves someone who moved on alone', async () => {
    const { nativeElement: host, componentInstance } = TestBed.createComponent(Host);
    const [button, input] = [host.querySelector('button'), host.querySelector('input')];
    document.body.append(host);
    componentInstance.moveFocus(returnTo('button'));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(document.activeElement).toBe(button);

    input.focus();
    expect(returnTo('button')(host)).toBeNull();
    host.remove();
  });
});
