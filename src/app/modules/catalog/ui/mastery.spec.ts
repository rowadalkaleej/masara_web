import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { MasteryField } from './mastery';

describe('MasteryField', () => {
  it('shows what the form gives it until it is gone', () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const control = new FormControl<object | null>({ text: { en: 'Four of five' } });
    const fixture = TestBed.createComponent(MasteryField);
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();
    const texts = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('textarea')].map((t) => t.value);
    expect(texts()).toEqual(['', 'Four of five']);
    control.setValue({ text: { ar: 'أربع من خمس' } });
    fixture.detectChanges();
    expect(texts()).toEqual(['أربع من خمس', '']);

    fixture.destroy();
    expect((control.valueChanges as Subject<unknown>).observed).toBe(false);
  });
});
