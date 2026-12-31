import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { focusMover } from './focus';

@Component({
  selector: 'app-test-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button">Go</button>`,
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
