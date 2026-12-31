import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { expectFocusWaitsOn } from '@shared/testing';
import { LogoUpload, MAX_LOGO_BYTES } from './logo-upload';

describe('LogoUpload', () => {
  function setUp() {
    TestBed.configureTestingModule({
      imports: [
        LogoUpload,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTheme()],
    });
    const fixture = TestBed.createComponent(LogoUpload);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const emitted: File[] = [];
    fixture.componentInstance.upload.subscribe((f) => emitted.push(f));
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
    function pick(file: File): string {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).textContent ?? '';
    }
    return { fixture, emitted, pick };
  }

  it('refuses a file of the wrong type or over 1 MB before uploading', () => {
    const { emitted, pick } = setUp();

    expect(pick(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))).toContain(
      'organization.files.unsupported_type',
    );
    expect(
      pick(new File([new Uint8Array(MAX_LOGO_BYTES + 1)], 'big.png', { type: 'image/png' })),
    ).toContain('organization.files.too_large');
    expect(emitted).toHaveLength(0);
  });

  it('hands a valid image to the parent', () => {
    const { emitted, pick } = setUp();
    pick(new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' }));
    expect(emitted.map((f) => f.name)).toEqual(['logo.png']);
  });

  it('gives the focus to "Upload" once the logo is removed, because its button goes', () => {
    const { fixture } = setUp();
    const show = (inputs: Record<string, unknown>) => {
      for (const [name, value] of Object.entries(inputs))
        fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    const button = (name: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
        b.textContent.includes(name),
      )!;
    show({ src: 'data:image/png;base64,AA' });
    button('organization.logo.remove').focus();
    show({ busy: true });
    expectFocusWaitsOn('organization.logo.remove');
    show({ busy: false, src: null });
    expect(document.activeElement).toBe(button('organization.logo.upload'));
  });
});
