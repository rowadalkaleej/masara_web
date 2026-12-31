import { Component, signal } from '@angular/core';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, NotificationService, provideHttp, provideTheme } from '@core';
import { HasUnsavedChanges } from '@shared';
import { expectFocusOn } from '@shared/testing';
import { Question, Questions } from './data-access/parent-item-models';
import { DIAGNOSIS_MY_CHILD_CARDS } from './diagnosis.extensions';
import { MY_CHILD } from './testing/open-my-child';
import { type } from './testing/sections';

const LIST = `${MY_CHILD}/parent-items`;
const ONE = `${LIST}/e1`;
const T = 'diagnosis.myQuestions';

const naming: Question = {
  itemId: 'i1',
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  unit: null,
  rating: null,
  value: null,
  answer: null,
  note: null,
};
const attention: Question = {
  ...naming,
  itemId: 'i2',
  nameAr: 'يركز',
  nameEn: 'Keeps attention',
  type: 'Quantity',
  unit: { ar: 'دقائق', en: 'minutes' },
};
const jumps: Question = {
  ...naming,
  itemId: 'i3',
  nameAr: 'يقفز',
  nameEn: 'Jumps',
  type: 'YesNo',
};
const questions: Questions = {
  educationalDiagnosisId: 'e1',
  items: [naming, attention, jumps],
  ratingMeanings: [
    { from: 0, to: 3, nameAr: 'مساعدة كاملة', nameEn: 'Full help' },
    { from: 4, to: 10, nameAr: 'مساعدة جزئية', nameEn: 'Partial help' },
  ],
  version: 5,
};
const empty = { rating: null, value: null, answer: null, note: null };

@Component({ selector: 'app-stub', template: '' })
class Stub {}

describe("the questions of the school on a child's page", () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<unknown>;
  let el: HTMLElement;
  let success: ReturnType<typeof vi.fn>;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  async function render() {
    await settle();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  /** Opens the card for child s1. `null` leaves the request unanswered. */
  async function open(answer: Questions[] | null = [questions], url = '/my-children/s1') {
    success = vi.fn();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, 'diagnosis/en': {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Stub }]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            permissions: () => new Set(),
            user: signal({ id: 'u9', mustChangePassword: false }),
          },
        },
        { provide: NotificationService, useValue: { success, error: vi.fn(), warn: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(await DIAGNOSIS_MY_CHILD_CARDS[0].load());
    fixture.componentRef.setInput('studentId', 's1');
    el = fixture.nativeElement;
    document.body.append(el);
    await render();
    if (answer) {
      http.expectOne(LIST).flush(answer);
      await render();
    }
  }

  afterEach(() => el.remove());

  const rows = () => [...el.querySelectorAll<HTMLElement>('.question')];
  const radios = (row: HTMLElement) => [
    ...row.querySelectorAll<HTMLInputElement>('input[type=radio]'),
  ];
  const button = (key: string, root: ParentNode = el) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key));
  async function save() {
    button('common.save')!.click();
    await render();
  }

  it('are only there when the school asked something', async () => {
    await open([]);
    expect(el.textContent!.trim()).toBe('');
  });

  it('are not there for a student who is not their child', async () => {
    await open(null);
    http.expectOne(LIST).flush(null, { status: 404, statusText: 'Not Found' });
    await render();
    expect(el.textContent!.trim()).toBe('');
  });

  it('can be asked for again when they could not be loaded', async () => {
    await open(null);
    http.expectOne(LIST).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    http.expectOne(LIST).flush([questions]);
    await render();
    expect(rows()).toHaveLength(3);
  });

  it('say what the answers are for, and that they can be changed until the school finishes', async () => {
    await open();
    expect(el.textContent).toContain(`${T}.intro`);
    expect(el.textContent).toContain(`${T}.untilFinished`);
  });

  it('are each answered in the way of their type, and saved with one button', async () => {
    await open();
    const [rated, counted, yesNo] = rows();
    expect(rated.textContent).toContain('يسمي الصور');
    expect(radios(rated)).toHaveLength(11);
    radios(rated)[4].click();
    expect(counted.textContent).toContain('دقائق');
    type(counted.querySelector<HTMLInputElement>('input[type=number]')!, '12.5');
    // A guardian who does not know leaves it empty: there is no "not assessed".
    expect(radios(yesNo)).toHaveLength(2);
    radios(yesNo)[1].click();
    await render();
    expect(rated.textContent).toContain('مساعدة جزئية');
    button('diagnosis.sections.note.add', rated)!.click();
    await render();
    type(rated.querySelector('textarea')!, 'Only at home');
    await save();
    const request = http.expectOne(ONE);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"5"');
    expect(request.request.body).toEqual({
      answers: [
        { itemId: 'i1', rating: 4, value: null, answer: null, note: 'Only at home' },
        { itemId: 'i2', rating: null, value: 12.5, answer: null, note: null },
        { itemId: 'i3', rating: null, value: null, answer: 'No', note: null },
      ],
    });
    request.flush({ ...questions, version: 6 });
    await render();
    expect(success).toHaveBeenCalledWith(`${T}.saved`);
  });

  it('are all optional', async () => {
    await open();
    await save();
    expect(http.expectOne(ONE).request.body).toEqual({
      answers: [
        { itemId: 'i1', ...empty },
        { itemId: 'i2', ...empty },
        { itemId: 'i3', ...empty },
      ],
    });
  });

  it('show the answers already given, which can be changed or left out again', async () => {
    await open([
      { ...questions, items: [{ ...naming, rating: 7, note: 'With help' }, attention, jumps] },
    ]);
    const [rated] = rows();
    expect(radios(rated)[7].checked).toBe(true);
    expect(rated.querySelector('textarea')!.value).toBe('With help');
    button('diagnosis.sections.items.clear', rated)!.click();
    await render();
    await save();
    expect(http.expectOne(ONE).request.body.answers[0]).toEqual({
      itemId: 'i1',
      ...empty,
      note: 'With help',
    });
  });

  describe('when the answers cannot be saved as they are', () => {
    const conflict = { status: 409, statusText: 'Conflict' };
    const refuse = async (code: string, options = { status: 400, statusText: 'Bad Request' }) => {
      http.expectOne(ONE).flush({ code }, options);
      await render();
    };
    const alert = () => el.querySelector('.alert[role=alert]')?.textContent ?? '';

    it('keep what was typed on a conflict with another guardian, beside their other answers', async () => {
      await open();
      radios(rows()[0])[4].click();
      await save();
      await refuse('common.concurrency_conflict', conflict);
      http.expectOne(LIST).flush([
        {
          ...questions,
          version: 8,
          items: [{ ...naming, rating: 9 }, { ...attention, value: 20 }, jumps],
        },
      ]);
      await render();
      expect(alert()).toContain(`${T}.conflict`);
      expect(radios(rows()[0])[4].checked).toBe(true);
      expect(rows()[1].querySelector('input')!.value).toBe('20');
      expect(success).not.toHaveBeenCalled();

      await save();
      const again = http.expectOne(ONE);
      expect(again.request.headers.get('If-Match')).toBe('"8"');
      expect(again.request.body.answers.slice(0, 2)).toEqual([
        { itemId: 'i1', ...empty, rating: 4 },
        { itemId: 'i2', ...empty, value: 20 },
      ]);
      again.flush({ ...questions, version: 9 });
      await render();
      expect(alert()).toBe('');
    });

    it.each(['closed', 'off'])('say so when the school has finished meanwhile: %s', async (why) => {
      await open();
      radios(rows()[0])[4].click();
      await save();
      await refuse(`diagnosis.parent_items.${why}`, conflict);
      http.expectOne(LIST).flush([]);
      await render();
      expect(alert()).toContain(`diagnosis.errors.parent_items.${why}`);
      expect(rows()).toHaveLength(0);
      expect(button('common.save')).toBeUndefined();
    });

    it('drop a question the school no longer asks, and keep what was typed for the others', async () => {
      await open();
      radios(rows()[2])[0].click();
      await save();
      await refuse('diagnosis.parent_items.item_not_asked');
      http.expectOne(LIST).flush([{ ...questions, version: 6, items: [jumps] }]);
      await render();
      expect(alert()).toContain('diagnosis.errors.parent_items.item_not_asked');
      expect(rows()).toHaveLength(1);
      expect(radios(rows()[0])[0].checked).toBe(true);
    });

    it('name the questions that are gone with an answer that was typed and not saved, and no other', async () => {
      await open();
      radios(rows()[0])[4].click();
      radios(rows()[2])[0].click();
      await save();
      await refuse('common.concurrency_conflict', conflict);
      // 'i1' was answered and 'i2' was not; both left with their section.
      http.expectOne(LIST).flush([{ ...questions, version: 6, items: [jumps] }]);
      await render();
      const gone = () => el.querySelector('.gone')?.textContent;
      expect(gone()).toContain(`${T}.notKept`);
      expect(gone()).toContain('يسمي الصور');
      expect(gone()).not.toContain('يركز');
      expect(radios(rows()[0])[0].checked).toBe(true);

      await save();
      expect(http.expectOne(ONE).request.body.answers).toEqual([
        { itemId: 'i3', ...empty, answer: 'Yes' },
      ]);
      expect(gone()).toBeUndefined();
    });

    it('stay as typed, with the reason, when the API refuses one of them', async () => {
      await open();
      radios(rows()[0])[4].click();
      await save();
      await refuse('diagnosis.parent_items.answer_does_not_fit');
      expect(alert()).toContain('diagnosis.errors.parent_items.answer_does_not_fit');
      expect(radios(rows()[0])[4].checked).toBe(true);
      expect(button('common.save')!.disabled).toBe(false);
      expect(button('common.save')!.getAttribute('aria-disabled')).toBeNull();
    });

    it('show an error of a field at that field', async () => {
      await open();
      button('diagnosis.sections.note.add', rows()[1])!.click();
      await render();
      type(rows()[1].querySelector('textarea')!, 'x');
      await save();
      http.expectOne(ONE).flush(
        {
          code: 'validation.failed',
          errors: [{ field: 'answers[1].note', code: 'validation.max_length' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await render();
      expect(
        rows()[1].querySelector('mat-form-field.mat-form-field-invalid textarea'),
      ).toBeTruthy();
      expect(alert()).toContain('validation.failed');
    });

    it('are not sent with a note of more than 2000 characters', async () => {
      await open();
      button('diagnosis.sections.note.add', rows()[0])!.click();
      await render();
      type(rows()[0].querySelector('textarea')!, 'x'.repeat(2001));
      await save();
      http.expectNone(ONE);
      expect(alert()).toContain('validation.failed');
      expect(document.activeElement).toBe(rows()[0].querySelector('textarea'));
      type(rows()[0].querySelector('textarea')!, 'x'.repeat(2000));
      await save();
      http.expectOne(ONE);
    });
  });

  it('keep what was typed while the save was under way', async () => {
    await open();
    radios(rows()[0])[4].click();
    await save();
    radios(rows()[2])[0].click();
    http
      .expectOne(ONE)
      .flush({ ...questions, version: 6, items: [{ ...naming, rating: 4 }, attention, jumps] });
    await render();
    expect(radios(rows()[2])[0].checked).toBe(true);
  });

  it('warn before the page is left with answers that are not saved', async () => {
    await open();
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    radios(rows()[0])[4].click();
    expect(leave()).toBe(true);
  });

  it("tell the child's page that it holds answers that are not saved, until they are", async () => {
    await open();
    const card = fixture.componentInstance as HasUnsavedChanges;
    expect(card.hasUnsavedChanges()).toBe(false);
    radios(rows()[0])[4].click();
    expect(card.hasUnsavedChanges()).toBe(true);
    await save();
    http
      .expectOne(ONE)
      .flush({ ...questions, version: 6, items: [{ ...naming, rating: 4 }, attention, jumps] });
    await render();
    expect(card.hasUnsavedChanges()).toBe(false);
  });

  it('are what a link to the questions leads to, and only such a link', async () => {
    await open([questions], '/my-children/s1#questions');
    expectFocusOn(`${T}.title`);
    TestBed.resetTestingModule();
    await open();
    expect(document.activeElement).toBe(document.body);
  });
});

it("has a way from the child's page to the diagnosis page", async () => {
  TestBed.configureTestingModule({
    imports: [TranslocoTestingModule.forRoot({ langs: { en: {}, 'diagnosis/en': {} } })],
    providers: [
      provideRouter([]),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
    ],
  });
  const fixture = TestBed.createComponent(await DIAGNOSIS_MY_CHILD_CARDS[1].load());
  fixture.componentRef.setInput('studentId', 's1');
  fixture.detectChanges();
  const link = (fixture.nativeElement as HTMLElement).querySelector('a')!;
  expect(link.getAttribute('href')).toBe('/my-children/s1/diagnosis');
});
