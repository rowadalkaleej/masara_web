import { Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusOn, expectFocusNotNowOn } from '@shared/testing';
import { ScaleLevel, ScaleLevelsField, scaleLevelsError } from './scale-levels';

const level = (value: number, code: string, meetsMastery = false): ScaleLevel =>
  ({ value, code, nameAr: 'م', nameEn: 'L', meetsMastery }) as ScaleLevel;

describe('scaleLevelsError', () => {
  it('accepts increasing values with one mastery level', () => {
    expect(scaleLevelsError([level(1, 'EMERGING'), level(2, 'MASTERED', true)])).toBeNull();
  });

  it('needs between 2 and 10 levels', () => {
    expect(scaleLevelsError([level(1, 'ONE', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_invalid',
    );
  });

  it('refuses the reserved "not assessed" codes', () => {
    expect(scaleLevelsError([level(0, 'na'), level(1, 'YES', true)])).toBe(
      'catalog.errors.evaluation_scales.reserved_level',
    );
  });

  it('refuses duplicate codes, values out of order and no mastery level', () => {
    expect(scaleLevelsError([level(1, 'A'), level(2, 'A', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_invalid',
    );
    expect(scaleLevelsError([level(2, 'A'), level(1, 'B', true)])).toBe(
      'catalog.errors.evaluation_scales.levels_order',
    );
    expect(scaleLevelsError([level(1, 'A'), level(2, 'B')])).toBe(
      'catalog.errors.evaluation_scales.mastery_required',
    );
  });
});

describe('ScaleLevelsField', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttp(), provideTheme()],
    });
    const control = new FormControl([level(1, 'A'), level(2, 'B'), level(3, 'C', true)]);
    const fixture = TestBed.createComponent(ScaleLevelsField);
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const remove = (row: number) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="common.remove ${row}"]`)!;
    const press = (row: number) => {
      remove(row).focus();
      remove(row).click();
      fixture.detectChanges();
    };
    return { control, fixture, remove, press };
  }

  it('gives the focus of a removed level to the next one, and to "Add" after the last one', () => {
    const { remove, press } = setup();
    press(1);
    expect(document.activeElement).toBe(remove(1));
    press(2);
    expect(document.activeElement!.tagName).toBe('BUTTON');
    expectFocusOn('catalog.scales.addLevel');
  });

  it('takes at most ten levels, and then says so at "Add"', () => {
    const { control, fixture } = setup();
    const add = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button'),
    ].find((b) => b.textContent.includes('catalog.scales.addLevel'))!;
    add.focus();
    for (let n = 0; n < 8; n++) {
      add.click();
      fixture.detectChanges();
    }
    expect(control.value).toHaveLength(10);
    expectFocusNotNowOn('catalog.scales.addLevel', 'catalog.scales.mostLevels');
  });

  it('tells the form once of each change, with the levels checked, and nothing after it is gone', () => {
    const { control, fixture, press } = setup();
    expect(control.valid).toBe(true);
    expect(control.dirty).toBe(false);
    const validity: boolean[] = [];
    const told = control.valueChanges.subscribe(() => validity.push(control.valid));
    press(3);
    expect(validity).toEqual([false]);
    expect(control.dirty).toBe(true);
    told.unsubscribe();
    fixture.destroy();
    expect((control.valueChanges as Subject<unknown>).observed).toBe(false);
  });
});
