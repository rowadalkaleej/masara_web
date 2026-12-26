import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, NotificationService, provideHttp, provideTheme } from '@core';
import { HasUnsavedChanges } from '@shared';
import { GuardianUpload } from './data-access/models';
import { DIAGNOSIS_MY_CHILD_CARDS } from './diagnosis.extensions';

const uploadsOf = (studentId: string) =>
  `/api/v1/diagnosis/my-children/${studentId}/report-uploads`;
const UPLOADS = uploadsOf('s1');

const waiting: GuardianUpload = {
  id: 'g2',
  fileName: 'new-report.pdf',
  sizeBytes: 2048,
  uploadedAt: '2026-03-02T08:00:00Z',
  state: 'Waiting',
  acceptedAt: null,
};
const accepted: GuardianUpload = {
  id: 'g1',
  fileName: 'old-report.pdf',
  sizeBytes: 1024,
  uploadedAt: '2026-02-01T08:00:00Z',
  state: 'Accepted',
  acceptedAt: '2026-02-05T08:00:00Z',
};

/** A file of a given size without its bytes. */
function fileOf(name: string, type: string, size = 1024): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}
const pdf = (name = 'new-report.pdf', size?: number) => fileOf(name, 'application/pdf', size);
const created = { status: 201, statusText: 'Created' };

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("the card of a guardian's uploads on their child's page", () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<unknown>;
  let el: HTMLElement;
  let success: ReturnType<typeof vi.fn>;

  async function render() {
    await settle();
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  /** Opens the card for child s1. `null` leaves the list unanswered. */
  async function open(uploads: GuardianUpload[] | null = []) {
    success = vi.fn();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, 'diagnosis/en': {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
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
            user: () => ({ id: 'u9', mustChangePassword: false }),
          },
        },
        { provide: NotificationService, useValue: { success, error: vi.fn(), warn: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(await DIAGNOSIS_MY_CHILD_CARDS.at(-1)!.load());
    fixture.componentRef.setInput('studentId', 's1');
    el = fixture.nativeElement;
    await render();
    if (uploads) {
      http.expectOne(UPLOADS).flush(uploads);
      await render();
    }
  }

  const button = (key: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(key));
  const submit = () => el.querySelector<HTMLButtonElement>('[type=submit]')!.click();

  function choose(file: File) {
    const picker = el.querySelector<HTMLInputElement>('#my-upload-file')!;
    Object.defineProperty(picker, 'files', { value: [file], configurable: true });
    picker.dispatchEvent(new Event('change'));
  }

  const rows = () => [...el.querySelectorAll('li')].map((li) => li.textContent!);

  it('lists what they sent with its state, and the date of an acceptance', async () => {
    await open([waiting, accepted]);
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toContain('new-report.pdf');
    expect(rows()[0]).toContain('02/03/2026');
    expect(rows()[0]).toContain('diagnosis.myUploads.states.Waiting');
    expect(rows()[0]).not.toContain('diagnosis.myUploads.acceptedOn');
    expect(rows()[1]).toContain('old-report.pdf');
    expect(rows()[1]).toContain('diagnosis.myUploads.states.Accepted');
    expect(rows()[1]).toContain('diagnosis.myUploads.acceptedOn');
    expect(rows()[1]).toContain('05/02/2026');
  });

  it("tells the child's page that a file is chosen and not sent yet", async () => {
    await open([]);
    const card = fixture.componentInstance as HasUnsavedChanges;
    expect(card.hasUnsavedChanges()).toBe(false);
    choose(pdf());
    expect(card.hasUnsavedChanges()).toBe(true);
    submit();
    http.expectOne(UPLOADS).flush(waiting, created);
    await render();
    expect(card.hasUnsavedChanges()).toBe(false);
  });

  it('sends a file for their child, which then waits, and says that the school checks it first', async () => {
    await open([accepted]);
    expect(el.textContent).toContain('diagnosis.myUploads.intro');
    choose(pdf());
    await render();
    expect(el.textContent).toContain('new-report.pdf');
    http.expectNone(UPLOADS);
    submit();
    const request = http.expectOne(UPLOADS);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect([...body.keys()]).toEqual(['file']);
    expect((body.get('file') as File).name).toBe('new-report.pdf');
    await render();
    submit();
    http.expectNone(UPLOADS);

    request.flush(waiting, created);
    await render();
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toContain('new-report.pdf');
    expect(rows()[0]).toContain('diagnosis.myUploads.states.Waiting');
    expect(success).toHaveBeenCalledExactlyOnceWith('diagnosis.myUploads.sent');
    // The form is ready for another file, and does not complain that there is none yet.
    expect(el.querySelector('form')!.textContent).not.toContain('new-report.pdf');
    expect(el.textContent).not.toContain('validation.required');
  });

  it('says when nothing was sent yet, and asks for a file', async () => {
    await open([]);
    expect(el.textContent).toContain('diagnosis.myUploads.empty');
    submit();
    await render();
    http.expectNone(UPLOADS);
    expect(el.textContent).toContain('validation.required');
  });

  it.each([
    ['a Word file', fileOf('a.docx', ''), 'report_uploads.file_type'],
    [
      'an Excel file',
      fileOf('a.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
      'report_uploads.file_type',
    ],
    ['a PDF of 10 MB and one byte', pdf('a.pdf', 10_485_761), 'medical_files.file_too_large'],
  ])('refuses %s before it is sent', async (_, file, code) => {
    await open();
    choose(file);
    submit();
    await render();
    http.expectNone(UPLOADS);
    expect(el.textContent).toContain(`diagnosis.errors.${code}`);
  });

  it.each([
    ['a PDF of exactly 10 MB', pdf('a.pdf', 10_485_760)],
    ['a JPG', fileOf('a.jpg', 'image/jpeg')],
    ['a PNG', fileOf('a.png', 'image/png')],
  ])('sends %s', async (_, file) => {
    await open();
    choose(file);
    submit();
    expect((http.expectOne(UPLOADS).request.body as FormData).get('file')).toBeInstanceOf(File);
  });

  it.each([
    [400, 'diagnosis.medical_files.file_type', 'diagnosis.errors.report_uploads.file_type'],
    [
      400,
      'diagnosis.medical_files.file_too_large',
      'diagnosis.errors.medical_files.file_too_large',
    ],
    [404, 'diagnosis.students.not_found', 'diagnosis.errors.report_uploads.not_your_child'],
  ])('says why the API refused the file, and keeps it: %s %s', async (status, code, key) => {
    await open();
    choose(pdf());
    submit();
    http.expectOne(UPLOADS).flush({ code }, { status, statusText: 'Refused' });
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(key);
    expect(rows().join()).not.toContain('new-report.pdf');
    expect(el.querySelector('form')!.textContent).toContain('new-report.pdf');
    submit();
    http.expectOne(UPLOADS);
  });

  it('shows nothing for a child who is not theirs', async () => {
    await open(null);
    http
      .expectOne(UPLOADS)
      .flush({ code: 'diagnosis.students.not_found' }, { status: 404, statusText: 'Not Found' });
    await render();
    expect(el.textContent!.trim()).toBe('');
  });

  it('can be tried again when the list could not be loaded', async () => {
    await open(null);
    http.expectOne(UPLOADS).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    button('common.retry')!.click();
    http.expectOne(UPLOADS).flush([accepted]);
    await render();
    expect(rows()).toHaveLength(1);
  });

  it('never carries a file, or the answer about it, over to another child', async () => {
    await open([]);
    choose(pdf('sent.pdf'));
    submit();
    const request = http.expectOne(UPLOADS);
    fixture.componentRef.setInput('studentId', 's2');
    await render();
    http.expectOne(uploadsOf('s2')).flush([]);
    await render();
    expect(el.textContent).not.toContain('sent.pdf');
    request.flush({ ...waiting, fileName: 'sent.pdf' }, created);
    await render();
    expect(el.textContent).not.toContain('sent.pdf');
    submit();
    http.expectNone(uploadsOf('s2'));
  });
});
