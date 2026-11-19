import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it('shows the translated status with its color class', () => {
    TestBed.configureTestingModule({
      imports: [
        StatusBadge,
        TranslocoTestingModule.forRoot({
          langs: { en: { status: { inactive: 'Inactive' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', 'inactive');
    fixture.detectChanges();

    const badge: HTMLElement = fixture.nativeElement.querySelector('span');
    expect(badge.textContent?.trim()).toBe('Inactive');
    expect(badge.classList).toContain('badge-inactive');
  });
});
