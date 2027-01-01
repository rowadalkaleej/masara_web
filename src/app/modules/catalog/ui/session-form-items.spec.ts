import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectArrowsToFollow, expectFocusOn } from '@shared/testing';
import { SessionAttachmentsField, SessionQuestionsField } from './session-form-items';

const question = (en: string) => ({
  text: { ar: 'س', en },
  timing: 'BeforeSession',
  required: false,
});

describe('the lists of a session form', () => {
  it.each<[string, Type<unknown>, object[], string]>([
    [
      'questions',
      SessionQuestionsField,
      [question('A'), question('B'), question('C')],
      'catalog.sessionForms.addQuestion',
    ],
    [
      'attachments',
      SessionAttachmentsField,
      [{ fileKind: 'Photo' }, { fileKind: 'Photo' }, { fileKind: 'Photo' }],
      'catalog.values.fileKinds.',
    ],
  ])(
    'give the focus of a removed one to the next one, and to "Add" after the last one: %s',
    (_, field, rows, add) => {
      TestBed.configureTestingModule({
        imports: [
          TranslocoTestingModule.forRoot({
            langs: { en: {} },
            translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          }),
        ],
        providers: [provideHttp(), provideTheme()],
      });
      const fixture = TestBed.createComponent(field);
      fixture.componentRef.setInput('control', new FormControl(rows));
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const removes = () => [
        ...el.querySelectorAll<HTMLButtonElement>('button[aria-label^="common.remove"]'),
      ];
      const press = (row: number) => {
        removes()[row].focus();
        removes()[row].click();
        fixture.detectChanges();
      };
      press(0);
      expect(removes()).toHaveLength(2);
      expect(document.activeElement).toBe(removes()[0]);
      press(1);
      expect(removes()).toHaveLength(1);
      expect(el.contains(document.activeElement)).toBe(true);
      expectFocusOn(add);
    },
  );

  it('keep the focus on the question that is moved, also when it is pressed again', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { catalog: { sessionForms: { question: 'Question {{n}}' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttp(), provideTheme()],
    });
    const fixture = TestBed.createComponent(SessionQuestionsField);
    const control = new FormControl(['A', 'B', 'C'].map(question));
    fixture.componentRef.setInput('control', control);
    document.body.append(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    await expectArrowsToFollow(
      (button) => {
        button.click();
        return fixture.whenStable();
      },
      () => control.value!.map((q) => q.text.en),
      ['A', 'B', 'C'],
      // A question has the name of its place.
      (_, place) => `Question ${place}`,
    );
  });
});
