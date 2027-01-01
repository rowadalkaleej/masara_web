import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, Subject } from 'rxjs';
import { Loaded } from '../../data/loaded';
import { named } from '../sentence/sentence';
import { ListSelect } from './list-select';

interface Item {
  id: string;
  nameAr: string;
  nameEn: string;
}
const one: Item = { id: '1', nameAr: 'أول', nameEn: 'One' };
const two: Item = { id: '2', nameAr: 'ثان', nameEn: 'Two' };

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListSelect, ReactiveFormsModule],
  template: `<app-list-select
    inputId="item"
    label="Item"
    emptyKey="none"
    [formControl]="control"
    [list]="list"
    [allText]="all()"
    (chosen)="chosen.push($event)"
  />`,
})
class Host {
  readonly answers: Subject<Item[]>[] = [];
  readonly parent = signal<string | null>('p');
  readonly list = Loaded.following<Item[]>(() => (this.parent() ? this.request() : null));
  readonly control = new FormControl<string | null>(null, Validators.required);
  readonly chosen: Item[] = [];
  readonly all = signal('');

  private request(): Observable<Item[]> {
    const answer = new Subject<Item[]>();
    this.answers.push(answer);
    return answer;
  }
}

describe('ListSelect', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  const texts = (ar: boolean) => ({
    none: ar ? 'لا شيء' : 'Nothing',
    common: {
      loading: ar ? 'جارٍ التحميل' : 'Loading',
      loadFailed: ar ? 'تعذّر التحميل' : 'Not loaded',
      retry: ar ? 'إعادة المحاولة' : 'Try again',
      chooseEarlierFirst: ar ? 'السابق أولًا' : 'Earlier first',
    },
  });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: texts(false), ar: texts(true) },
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
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      ],
    });
    await TestBed.inject(LanguageService).use('en');
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const select = () => root().querySelector<HTMLElement>('#item')!;
  const options = () => [...document.querySelectorAll<HTMLElement>('mat-option')];
  const optionTexts = () => options().map((o) => o.textContent.trim());
  const status = () => root().querySelector('[role=status]')!.textContent;
  const retry = () => root().querySelector<HTMLButtonElement>('button[aria-label="Try again"]');
  const open = async () => {
    select().click();
    await fixture.whenStable();
  };
  const press = async (key: string, keyCode: number) => {
    select().dispatchEvent(new KeyboardEvent('keydown', { key, keyCode, bubbles: true }));
    await fixture.whenStable();
  };
  const answer = async (...items: Item[]) => {
    host.answers.at(-1)!.next(items);
    await fixture.whenStable();
  };
  const fail = async () => {
    host.answers.at(-1)!.error(new Error('no'));
    await fixture.whenStable();
  };

  it('marks a name in the other language, in the list and once it is chosen', async () => {
    await answer({ id: '1', nameAr: 'أول', nameEn: 'أول' }, two);
    await open();
    expect(options().map((o) => o.querySelector('bdi')!.lang)).toEqual(['ar', '']);
    options()[0].click();
    await fixture.whenStable();
    expect(select().textContent).toContain('أول');
    expect(select().lang).toBe('ar');
  });

  it('opens while it loads, says so, and shows the entries when they arrive', async () => {
    await open();
    expect(select().getAttribute('aria-expanded')).toBe('true');
    expect(optionTexts()).toEqual(['Loading']);
    expect(options()[0].getAttribute('aria-disabled')).toBe('true');
    expect(status()).toBe('Loading');

    await answer(one, two);
    expect(optionTexts()).toEqual(['One', 'Two']);
    expect(status()).toBe('');

    options()[1].click();
    await fixture.whenStable();
    expect(host.control.value).toBe('2');
    expect(host.chosen).toEqual([two]);
    expect(select().textContent).toContain('Two');
  });

  it('says that it could not be loaded, and tries again', async () => {
    expect(retry()).toBeNull();
    await fail();
    expect(status()).toBe('Not loaded');
    expect(select().textContent).toContain('Not loaded');
    await open();
    expect(optionTexts()).toEqual(['Not loaded']);
    await press('Escape', 27);

    retry()!.click();
    await fixture.whenStable();
    expect(select().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(select());
    expect(retry()).toBeNull();
    expect(host.answers.length).toBe(2);

    await answer(one);
    await open();
    expect(optionTexts()).toEqual(['One']);
  });

  it('follows the language', async () => {
    await open();
    await TestBed.inject(LanguageService).use('ar');
    await fixture.whenStable();
    expect(optionTexts()).toEqual(['جارٍ التحميل']);
    expect(status()).toBe('جارٍ التحميل');
    await answer(one);
    expect(optionTexts()).toEqual(['أول']);
  });

  it('says that there is nothing to choose', async () => {
    await answer();
    await open();
    expect(optionTexts()).toEqual(['Nothing']);
    expect(status()).toBe('Nothing');
    expect(retry()).toBeNull();
  });

  it('does not skip the first entry when the arrow keys were used while it loaded', async () => {
    await press('Enter', 13);
    await press('ArrowDown', 40);
    await answer(one, two);
    await press('Enter', 13);
    expect(host.control.value).toBe('1');
  });

  it('shows the value that it was given before the entries arrived, also when there is only one', async () => {
    host.control.setValue('1');
    await answer(one);
    expect(select().textContent).toContain('One');
  });

  it('waits for what it depends on, and never offers the entries of the earlier choice', async () => {
    await answer(one);
    host.parent.set(null);
    await fixture.whenStable();
    await open();
    expect(optionTexts()).toEqual(['Earlier first']);

    host.parent.set('q');
    await fixture.whenStable();
    expect(optionTexts()).toEqual(['Loading']);
    await answer(two);
    expect(optionTexts()).toEqual(['Two']);
  });

  it('takes its error and its disabled state from the control', async () => {
    await answer(one);
    expect(select().getAttribute('aria-invalid')).toBe('false');
    await open();
    expect(host.control.touched).toBe(false);
    await press('Escape', 27);
    expect(host.control.touched).toBe(true);
    expect(select().getAttribute('aria-invalid')).toBe('true');

    host.control.disable();
    await fixture.whenStable();
    expect(select().getAttribute('aria-disabled')).toBe('true');
  });

  describe('with an entry for all', () => {
    beforeEach(async () => {
      host.all.set('All');
      await fixture.whenStable();
    });

    it('shows and offers it from the start, and takes it back', async () => {
      expect(select().textContent).toContain('All');
      await open();
      expect(optionTexts()).toEqual(['All', 'Loading']);
      expect(options().map((o) => o.getAttribute('aria-disabled'))).toEqual(['false', 'true']);
      await answer(one, two);
      expect(optionTexts()).toEqual(['All', 'One', 'Two']);

      options()[2].click();
      await fixture.whenStable();
      expect(host.control.value).toBe('2');
      await open();
      options()[0].click();
      await fixture.whenStable();
      expect(host.control.value).toBeNull();
      expect(select().textContent).toContain('All');
      expect(host.chosen).toEqual([two]);
    });

    it('says that the entries could not be loaded, and never "all" for one that was chosen', async () => {
      await fail();
      expect(select().textContent).toContain('All');
      expect(status()).toBe('Not loaded');
      await open();
      expect(optionTexts()).toEqual(['All', 'Not loaded']);
      await press('Escape', 27);

      host.control.setValue('2');
      await fixture.whenStable();
      expect(select().textContent).toContain('Not loaded');
      expect(select().textContent).not.toContain('All');

      retry()!.click();
      await answer(one, two);
      expect(select().textContent).toContain('Two');
    });
  });

  it('has each name in the text of an entry as an element of its own, and its plain text when chosen', async () => {
    const text = `${named('منى')} · outside`;
    host.answers[0].next([{ id: '1', nameAr: text, nameEn: text }]);
    host.control.setValue('1');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.mat-mdc-select-value')!.textContent!.trim()).toBe('منى · outside');
    el.querySelector<HTMLElement>('mat-select')!.click();
    await fixture.whenStable();
    const names = [...document.querySelectorAll<HTMLElement>('mat-option bdi')];
    expect(names.map((name) => [name.textContent, name.lang])).toEqual([['منى', 'ar']]);
  });
});
