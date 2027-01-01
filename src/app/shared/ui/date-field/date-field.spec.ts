import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { EffectiveSettingsService, LanguageService, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import ar from '../../../../../public/i18n/ar.json';
import en from '../../../../../public/i18n/en.json';
import { canBePressed, expectFocusNotNowOn, expectFocusOn } from '../../testing';
import { FormField } from '../form-field/form-field';
import { DateField } from './date-field';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateField, FormField, FormsModule, ReactiveFormsModule],
  template: `
    <app-form-field label="Born" for="born" [required]="true" [control]="control">
      <app-date-field
        inputId="born"
        [formControl]="control"
        [min]="min()"
        [max]="max()"
        [showHijri]="true"
      />
    </app-form-field>
    <app-date-field
      inputId="from"
      label="From"
      [ngModel]="from() ?? ''"
      (ngModelChange)="from.set($event || null)"
    />
  `,
})
class Host {
  readonly control = new FormControl('', { nonNullable: true, validators: Validators.required });
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  /** Null for none, as a filter keeps it. */
  readonly from = signal<string | null>(null);
}

describe('DateField', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  const dateFormat = signal('dd/MM/yyyy');

  beforeEach(async () => {
    dateFormat.set('dd/MM/yyyy');
    TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: {
            availableLangs: ['en', 'ar'],
            defaultLang: 'en',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: EffectiveSettingsService,
          useValue: {
            dateFormat,
            timeZone: signal('Asia/Riyadh'),
            weekStart: signal('sunday'),
          },
        },
      ],
    });
    await TestBed.inject(LanguageService).use('en');
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
  });
  afterEach(() => fixture.destroy());

  const root = () => fixture.nativeElement as HTMLElement;
  const field = (id = 'born') => root().querySelector<HTMLInputElement>(`#${id}`)!;
  const alerts = () =>
    [...root().querySelectorAll('[role=alert]')].map((e) =>
      e.textContent.trim().replace(/[\u2066-\u2069]/g, ''),
    );
  const type = async (text: string, id = 'born') => {
    field(id).value = text;
    field(id).dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  const leave = async (id = 'born') => {
    field(id).dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
  };

  it('takes a date typed in the format of the school, and gives the form its ISO day', async () => {
    await type('1/5/2017');
    expect(host.control.value).toBe('2017-05-01');
    expect(host.control.dirty).toBe(true);
    await leave();
    expect(field().value).toBe('01/05/2017');
  });

  it('shows the day of the form in the format of the school, also when that changes', async () => {
    host.control.setValue('2017-05-01');
    await fixture.whenStable();
    expect(field().value).toBe('01/05/2017');
    dateFormat.set('MM/dd/yyyy');
    await fixture.whenStable();
    expect(field().value).toBe('05/01/2017');
    await type('12/31/2017');
    expect(host.control.value).toBe('2017-12-31');
  });

  it.each([
    ['31/12/2017', '2017-12-31'],
    ['31-12-2017', '2017-12-31'],
    ['31.12.2017', '2017-12-31'],
    ['31122017', '2017-12-31'],
    ['٣١/١٢/٢٠١٧', '2017-12-31'],
    // The year comes first in no other order, so this one is always clear.
    ['2017-12-31', '2017-12-31'],
    ['29/02/2024', '2024-02-29'],
    ['29/02/2023', ''],
    ['12/31/2017', ''],
    ['31/12/17', ''],
    ['31/12', ''],
    ['soon', ''],
  ])('reads %s as "%s"', async (text, day) => {
    await type(text);
    expect(host.control.value).toBe(day);
  });

  it('says how to write a date that it cannot read, and not that the field is empty', async () => {
    await type('45/45/2017');
    expect(alerts()).toEqual([]);
    await leave();
    expect(alerts()).toEqual(['Enter a valid date, like 31/12/2026.']);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().value).toBe('45/45/2017');
    expect(field().getAttribute('aria-required')).toBe('true');
    await type('');
    expect(alerts()).toEqual(['This field is required.']);
  });

  it('refuses a day outside the limits, until the limits change', async () => {
    host.min.set('2026-03-01');
    host.max.set('2026-03-31');
    await type('28/02/2026');
    await leave();
    expect(alerts()).toEqual(['Choose 01/03/2026 or a later date.']);
    await type('01/04/2026');
    expect(alerts()).toEqual(['Choose 31/03/2026 or an earlier date.']);
    host.max.set('2026-04-30');
    await fixture.whenStable();
    expect(alerts()).toEqual([]);
    expect(host.control.valid).toBe(true);
  });

  it('does not miss a date while its calendar is opened with a mouse, also in Safari, where the button takes no focus', async () => {
    const open = root().querySelector<HTMLButtonElement>('button[aria-label="Open calendar"]')!;
    open.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    await leave();
    expect(alerts()).toEqual([]);
    open.click();
    await fixture.whenStable();
    expect(alerts()).toEqual([]);

    // Going on without a date.
    field().dispatchEvent(new FocusEvent('focus'));
    await leave();
    expect(alerts()).toEqual(['This field is required.']);
  });

  it('forgets an unreadable text when the form is set again', async () => {
    await type('soon');
    host.control.reset('');
    await fixture.whenStable();
    expect(field().value).toBe('');
    host.control.setValue('2026-03-01');
    expect(field().value).toBe('01/03/2026');
    expect(host.control.valid).toBe(true);
  });

  it('is disabled with its control', async () => {
    host.control.disable();
    await fixture.whenStable();
    expect(field().disabled).toBe(true);
    const calendar = root().querySelector<HTMLButtonElement>('button[aria-label="Open calendar"]')!;
    expect(calendar.disabled).toBe(true);
  });

  it('is opened by keyboard, and a day is picked from the calendar', async () => {
    host.control.setValue('2026-03-10');
    host.max.set('2026-03-20');
    await fixture.whenStable();
    const down = { key: 'ArrowDown', keyCode: 40, altKey: true, bubbles: true };
    field().dispatchEvent(new KeyboardEvent('keydown', down));
    await fixture.whenStable();
    const dialog = document.querySelector('[role=dialog]')!;
    const name = document.getElementById(dialog.getAttribute('aria-labelledby')!)!;
    expect(name.textContent).toContain('Born');
    const day = (n: string) =>
      [...dialog.querySelectorAll<HTMLButtonElement>('button.mat-calendar-body-cell')].find(
        (b) => b.textContent.trim() === n,
      )!;
    expect(dialog.querySelector('app-calendar-header button')!.getAttribute('aria-label')).toMatch(
      /^MARCH 2026 – Choose/,
    );
    expect(day('21').getAttribute('aria-disabled')).toBe('true');
    expect(day('12').getAttribute('aria-label')).toBe('12 March 2026');
    day('12').click();
    await fixture.whenStable();
    expect(host.control.value).toBe('2026-03-12');
    expect(host.control.dirty).toBe(true);
    expect(field().value).toBe('12/03/2026');
  });

  it('turns to no month without a day to choose, and the arrow that did so says why', async () => {
    host.control.setValue('2026-03-10');
    host.min.set('2026-02-20');
    host.max.set('2026-03-20');
    await fixture.whenStable();
    const down = { key: 'ArrowDown', keyCode: 40, altKey: true, bubbles: true };
    field().dispatchEvent(new KeyboardEvent('keydown', down));
    await fixture.whenStable();
    const arrow = (name: string) =>
      document.querySelector<HTMLElement>(`app-calendar-header [aria-label="${name}"]`)!;
    // The calendar gives the focus to its day a moment after it opens, and would take it from the arrow. The day goes away with its month.
    await vi.waitFor(() => expectFocusOn('10'));
    arrow('Next month').focus();
    expectFocusNotNowOn('Next month', 'Nothing later can be chosen');
    arrow('Previous month').focus();
    expect(canBePressed(arrow('Previous month'))).toBe(true);
    arrow('Previous month').click();
    await fixture.whenStable();
    expectFocusNotNowOn('Previous month', 'Nothing earlier can be chosen');
    expect(canBePressed(arrow('Next month'))).toBe(true);
  });

  it('shows the Hijri date below, in Western digits in both languages', async () => {
    host.control.setValue('2026-03-01');
    await fixture.whenStable();
    const below = () =>
      document.getElementById(field().getAttribute('aria-describedby')!)!.textContent;
    expect(below()).toMatch(/12.*1447/);
    await TestBed.inject(LanguageService).use('ar');
    await fixture.whenStable();
    expect(below()).toMatch(/^12 رمضان 1447/);
  });

  it('works alone as a filter, and then says itself what is wrong', async () => {
    expect(field('from').getAttribute('aria-label')).toBe('From');
    await type('01/03/2026', 'from');
    expect(host.from()).toBe('2026-03-01');
    await type('01/03/20', 'from');
    expect(host.from()).toBeNull();
    expect(field('from').value).toBe('01/03/20');
    await leave('from');
    expect(alerts()).toEqual(['Enter a valid date, like 31/12/2026.']);
    const described = field('from').getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(described)?.textContent).toBe(
      'Enter a valid date, like \u206631/12/2026\u2069.',
    );
  });

  describe('a press on the button of the calendar', () => {
    const press = () => {
      field().focus();
      root()
        .querySelector('mat-datepicker-toggle button')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      // Safari gives the focus to nothing then.
      field().blur();
    };
    const end = (type: string, at: Element | null) => {
      document.elementFromPoint = () => at;
      document.dispatchEvent(new PointerEvent(type));
    };

    it('is not leaving the field', () => {
      press();
      end('pointerup', root().querySelector('mat-datepicker-toggle button'));
      expect(host.control.touched).toBe(false);
    });

    it.each([
      ['ends elsewhere', 'pointerup'],
      ['turns into a swipe', 'pointercancel'],
    ])('that %s leaves it', (_, type) => {
      press();
      end(type, document.body);
      expect(host.control.touched).toBe(true);
    });

    it('that ends elsewhere leaves the field only once the focus goes from it', () => {
      press();
      field().focus();
      press();
      field().focus();
      end('pointercancel', null);
      expect(host.control.touched).toBe(false);
      field().blur();
      expect(host.control.touched).toBe(true);
    });
  });
});
