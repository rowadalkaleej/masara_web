import { TestBed } from '@angular/core/testing';
import { PageHeader } from './page-header';

describe('PageHeader', () => {
  it('isolates the direction of the title and the subtitle', () => {
    const fixture = TestBed.createComponent(PageHeader);
    fixture.componentRef.setInput('title', 'Can he come?');
    fixture.componentRef.setInput('subtitle', 'Layan (Lulu)');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1 > bdi')?.textContent).toBe('Can he come?');
    expect(el.querySelector('p > bdi')?.textContent).toBe('Layan (Lulu)');
    // The blocks themselves keep the direction of the page, and so its alignment.
    expect(el.querySelector('[dir]')).toBeNull();
  });
});
