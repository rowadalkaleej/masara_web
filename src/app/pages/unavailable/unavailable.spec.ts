import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Unavailable } from './unavailable';
import { canBePressed } from '@shared/testing';

describe('Unavailable', () => {
  it.each([
    ['/diagnosis/referrals/to-decide?state=all', '/diagnosis/referrals/to-decide?state=all'],
    ['//evil.example', '/'],
  ])('tries %s again as %s', async (returnUrl, expected) => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([])],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Unavailable);
    fixture.componentRef.setInput('returnUrl', returnUrl);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    button.focus();
    button.click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(expected);
    expect(canBePressed(button)).toBe(true);
  });
});
