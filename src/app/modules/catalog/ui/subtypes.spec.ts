import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideHttp, provideTheme } from '@core';
import { expectArrowsToFollow } from '@shared/testing';
import { Subtype, SubtypesField, errorRow, subtypesError } from './subtypes';

const subtype = (code: string, nameAr = 'م', nameEn = 'S'): Subtype => ({ code, nameAr, nameEn });

describe('subtypesError', () => {
  it('accepts no sub-types, and complete ones with different codes', () => {
    expect(subtypesError([])).toBeNull();
    expect(subtypesError([subtype('WITH_ID'), subtype('NO_ID')])).toBeNull();
  });

  it('names the row that misses a code or a name', () => {
    const code = 'catalog.errors.medical_diagnoses.subtypes_invalid';
    expect(subtypesError([subtype('A'), subtype('')])).toEqual({ row: 1, code });
    expect(subtypesError([subtype('A', ' ')])).toEqual({ row: 0, code });
    expect(subtypesError([subtype('NOT VALID')])).toEqual({ row: 0, code });
  });

  it('refuses a repeated code', () => {
    expect(subtypesError([subtype('A'), subtype('a')])).toEqual({
      row: 1,
      code: 'catalog.errors.medical_diagnoses.subtypes_duplicate',
    });
  });

  it('takes 50 sub-types, and marks the first one too many', () => {
    const list = Array.from({ length: 51 }, (_, i) => subtype(`S${i}`));
    expect(subtypesError(list.slice(0, 50))).toBeNull();
    expect(subtypesError(list)).toEqual({
      row: 50,
      code: 'catalog.errors.medical_diagnoses.subtypes_too_many',
    });
  });

  it('takes names of 200 characters in either language, and names the row of a longer one', () => {
    const code = 'catalog.errors.medical_diagnoses.subtypes_name_too_long';
    const longest = 'x'.repeat(200);
    expect(subtypesError([subtype('A', longest, ` ${longest} `)])).toBeNull();
    expect(subtypesError([subtype('A'), subtype('B', longest + 'x')])).toEqual({ row: 1, code });
    expect(subtypesError([subtype('A', 'م', longest + 'x')])).toEqual({ row: 0, code });
  });
});

describe('errorRow', () => {
  it('reads the row from an API field path', () => {
    expect(errorRow('attributes.subtypes[1]')).toBe(1);
    expect(errorRow('attributes.subtypes[12].code')).toBe(12);
    expect(errorRow('attributes.subtypes')).toBeNull();
    expect(errorRow(undefined)).toBeNull();
  });
});

describe('SubtypesField', () => {
  function setup(value: Subtype[] | null) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttp(), provideTheme()],
    });
    const control = new FormControl<unknown>(value);
    const fixture = TestBed.createComponent(SubtypesField);
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    const click = (label: string) => {
      el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
      fixture.detectChanges();
    };
    return { control, fixture, el, click };
  }

  it('moves and removes rows, and holds null once the last one is gone', () => {
    const { control, click } = setup([subtype('A'), subtype('B')]);
    expect(control.dirty).toBe(false);

    click('definitions.order.down · م');
    expect((control.value as Subtype[]).map((s) => s.code)).toEqual(['B', 'A']);

    click('common.remove 1');
    click('common.remove 1');
    expect(control.value).toBeNull();
    expect(control.valid).toBe(true);
  });

  it('keeps the focus on the row that is moved, also when it is pressed again', async () => {
    const { control, fixture } = setup(['A', 'B', 'C'].map((name) => subtype(name, name, name)));
    await expectArrowsToFollow(
      (button) => {
        button.click();
        return fixture.whenStable();
      },
      () => (control.value as Subtype[]).map((s) => s.code),
      ['A', 'B', 'C'],
    );
  });

  it('gives the focus of a removed row to the next one, and to "Add" after the last one', () => {
    const { fixture, el } = setup([subtype('A'), subtype('B'), subtype('C')]);
    const remove = (row: number) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="common.remove ${row}"]`)!;
    const press = (row: number) => {
      remove(row).focus();
      remove(row).click();
      fixture.detectChanges();
    };
    press(1);
    expect(document.activeElement).toBe(remove(1));
    press(2);
    expect(document.activeElement).toBe(el.querySelector('.add'));
  });

  it('adds a row that must be completed, and trims what is typed', () => {
    const { control, fixture, el } = setup(null);
    el.querySelector<HTMLButtonElement>('.add')!.click();
    fixture.detectChanges();
    expect(control.invalid).toBe(true);

    const type = (index: number, text: string) => {
      const input = el.querySelectorAll('input')[index];
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    type(0, 'with_id');
    type(1, ' مع ');
    type(2, ' With ');
    expect(control.valid).toBe(true);
    expect(control.value).toEqual([subtype('WITH_ID', 'مع', 'With')]);
  });

  it('shows the values the form loads later', () => {
    const { control, fixture, el } = setup(null);
    control.reset([subtype('A'), subtype('B')]);
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(control.valid).toBe(true);
    control.reset(null);
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it("marks the row of the API's error", () => {
    const { control, fixture, el } = setup([subtype('A'), subtype('B')]);
    control.setErrors({ api: { field: 'attributes.subtypes[1]', code: 'validation.invalid' } });
    fixture.detectChanges();
    const rows = [...el.querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.classList.contains('invalid'))).toEqual([false, true]);
  });
});
