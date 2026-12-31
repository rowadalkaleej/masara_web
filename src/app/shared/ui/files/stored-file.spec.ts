import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '../../testing';
import { FileAccess, StoredFile } from './stored-file';

describe('StoredFile', () => {
  it('is read once, and keeps the focus on its name when that fails', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    const answer = new Subject<Blob>();
    const file: FileAccess = {
      id: 'f1',
      fileName: 'report.pdf',
      read: vi.fn(() => answer),
      openings: null,
      errorKey: () => 'errors.unavailable',
    };
    const fixture = TestBed.createComponent(StoredFile);
    fixture.componentRef.setInput('file', file);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = el.querySelector('button')!;
    button.focus();
    button.click();
    await fixture.whenStable();
    expectFocusWaitsOn('report.pdf');
    button.click();
    expect(file.read).toHaveBeenCalledTimes(1);
    answer.error({ status: 503, code: 'unexpected' });
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('errors.unavailable');
    expect(canBePressed(expectFocusOn('report.pdf'))).toBe(true);
  });
});
