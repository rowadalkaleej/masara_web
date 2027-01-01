import { HttpEventType } from '@angular/common/http';
import { expectFocusWaitsOn } from '@shared/testing';
import { IepSessionRecord } from './data-access/session-models';
import { mona, sara } from './testing/iep-data';
import {
  NO_ANSWER,
  OpenedSession,
  SESSION,
  openSession,
  refusedWith,
  useSessionClock,
  words,
} from './testing/open-session';
import { dialog } from './testing/page-actions';
import { complete, planned, recording, removal, sessionFile } from './testing/session-data';

const T = 'iep.record.files.';
const FILES = `${SESSION}/files`;
const adding: IepSessionRecord = { ...recording, canAddFile: true };

const card = (p: OpenedSession) => p.el.querySelector<HTMLElement>('app-session-files')!;
const rows = (p: OpenedSession) => [...card(p).querySelectorAll<HTMLElement>('.files > li')];
const uploads = (p: OpenedSession) => [
  ...card(p).querySelectorAll<HTMLElement>('app-file-uploads li'),
];
const button = (p: OpenedSession, key: string, root: ParentNode = card(p)) =>
  [...root.querySelectorAll('button')].find((b) => words(b)?.startsWith(key));
const pick = async (p: OpenedSession, kind: string, ...files: File[]) => {
  const input = card(p).querySelector<HTMLInputElement>(`input[data-kind=${kind}]`)!;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
  await p.render();
};
const film = (name = 'IMG_0042.MOV') => new File(['film'], name, { type: 'video/quicktime' });
/** What the API makes of it. */
const ofFilm = (id: string, addedBy = sara) =>
  sessionFile(id, { kind: 'Video', fileName: 'IMG_0042.MOV', sizeBytes: film().size, addedBy });
const ofSize = (bytes: number) => {
  const file = film();
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};
const write = async (p: OpenedSession, text: string) => {
  const field = card(p).querySelector<HTMLTextAreaElement>('.form textarea')!;
  field.value = text;
  field.dispatchEvent(new Event('input'));
  await p.render();
};
const alertIn = (root: Element) => words(root.querySelector('[role=alert]'));

useSessionClock();

describe('adding a file to a session', () => {
  it('offers a button for each kind, which asks for a file and not for the camera', async () => {
    const page = await openSession(adding);
    const inputs = [...card(page).querySelectorAll<HTMLInputElement>('input[type=file]')];
    expect(inputs.map((i) => i.dataset['kind'])).toEqual(['Photo', 'Video', 'Audio', 'ReportFile']);
    expect(inputs.some((i) => i.hasAttribute('capture'))).toBe(false);
    expect(inputs[1].accept).toContain('.mov');
    expect(inputs[2].accept).toContain('.m4a');
    expect(inputs[3].accept).toBe('.pdf,.docx,.xlsx');
  });

  it('says how far it is, and that it arrived', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    const sent = page.http.expectOne(FILES);
    const form = sent.request.body as FormData;
    expect([form.get('kind'), (form.get('file') as File).name]).toEqual(['Video', 'IMG_0042.MOV']);
    expect(sent.request.reportUploadProgress).toBe(true);
    sent.event({ type: HttpEventType.UploadProgress, loaded: 30, total: 120 });
    await page.render();
    expect(card(page).querySelector('mat-progress-bar')!.getAttribute('aria-valuenow')).toBe('25');

    const added = sessionFile('f1', { kind: 'Video', fileName: 'IMG_0042.MOV' });
    sent.flush({ ...adding, files: [added] });
    await page.render();

    expect(uploads(page)).toHaveLength(0);
    expect(words(card(page).querySelector('[role=status]'))).toBe(`${T}arrived`);
    expect(words(rows(page)[0])).toContain(`IMG_0042.MOV ${T}kinds.Video`);
  });

  it('says clearly that it failed, and sends it again when the person wants', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    page.http.expectOne(FILES).flush(...NO_ANSWER);
    await page.render();
    // It looks on the session before it says so.
    expect(alertIn(card(page))).toBeUndefined();
    page.http.expectOne(SESSION).flush(adding);
    await page.render();
    expect(alertIn(uploads(page)[0])).toBe(`${T}notAdded ${T}notArrived`);
    expect(rows(page)).toHaveLength(0);

    const again = button(page, 'common.retry')!;
    await page.click(again);
    page.http.expectNone(FILES);
    page.http.expectOne(SESSION).flush(adding);
    await page.render();
    const sent = page.http.expectOne(FILES);
    sent.event({ type: HttpEventType.UploadProgress, loaded: 60, total: 120 });
    await page.render();
    expect(button(page, 'common.retry')).toBeUndefined();
    // The second tap of a double one.
    again.click();
    await page.render();
    expect(words(uploads(page)[0])).toContain(`${T}percent`);
    expect(card(page).querySelector('mat-progress-bar')!.getAttribute('aria-valuenow')).toBe('50');
    sent.flush({ ...adding, files: [sessionFile('f1')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(1);
  });

  it('is there when only its answer was lost, and is not sent again', async () => {
    const page = await openSession({ ...adding, files: [ofFilm('f0')] });
    await pick(page, 'Video', film());
    page.http.expectOne(FILES).flush(...NO_ANSWER);
    await page.render();
    page.http.expectOne(SESSION).flush({ ...adding, files: [ofFilm('f0'), ofFilm('f1')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(2);
    expect(words(card(page).querySelector('[role=status]'))).toBe(`${T}arrived`);
    page.http.expectNone(FILES);
  });

  it('is known again although the API cleaned its name', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film('IMG\u0007_\u200f0042.MOV'));
    page.http.expectOne(FILES).flush(...NO_ANSWER);
    await page.render();
    page.http.expectOne(SESSION).flush({ ...adding, files: [ofFilm('f1')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(1);
    page.http.expectNone(FILES);
  });

  it('is not taken for another one of the same size that arrived', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film('a.mov'), film('b.mov'));
    page.http.expectOne(FILES).flush(...NO_ANSWER);
    await page.render();
    page.http.expectOne(SESSION).flush(adding);
    await page.render();
    const now = { ...adding, files: [ofFilm('f2')] };
    page.http.expectOne(FILES).flush(now);
    await page.render();
    expect(uploads(page)).toHaveLength(1);

    await page.click(button(page, 'common.retry')!);
    page.http.expectOne(SESSION).flush(now);
    await page.render();
    const sent = page.http.expectOne(FILES).request.body as FormData;
    expect((sent.get('file') as File).name).toBe('a.mov');
  });

  it('is looked for first when nobody could tell, and what somebody else added is not it', async () => {
    const page = await openSession(adding);
    const lose = async () => {
      page.http.expectOne(FILES).flush(...NO_ANSWER);
      await page.render();
      page.http.expectOne(SESSION).flush(...NO_ANSWER);
      await page.render();
    };
    await pick(page, 'Video', film());
    await lose();
    expect(alertIn(uploads(page)[0])).toBe(`${T}notKnown`);

    // Without a connection "Try again" sends nothing.
    await page.click(button(page, 'common.retry')!);
    page.http.expectOne(SESSION).flush(...NO_ANSWER);
    await page.render();
    page.http.expectNone(FILES);
    expect(alertIn(uploads(page)[0])).toBe(`${T}notKnown`);

    await page.click(button(page, 'common.retry')!);
    page.http.expectOne(SESSION).flush({ ...adding, files: [ofFilm('f1', mona)] });
    await page.render();
    await lose();

    await page.click(button(page, 'common.retry')!);
    page.http.expectOne(SESSION).flush({ ...adding, files: [ofFilm('f1', mona), ofFilm('f2')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(2);
    page.http.expectNone(FILES);
  });

  it('is not hidden when the person gives it up after its answer was lost', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    page.http.expectOne(FILES).flush(...NO_ANSWER);
    await page.render();
    page.http.expectOne(SESSION).flush(...NO_ANSWER);
    await page.render();
    await page.click(button(page, 'common.close', uploads(page)[0])!);
    page.http.expectOne(SESSION).flush({ ...adding, files: [ofFilm('f1')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(1);
  });

  it('refuses one that is too large before it is sent, and says why the API does not take another', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', ofSize(50 * 1024 * 1024 + 1));
    page.http.expectNone(FILES);
    expect(alertIn(uploads(page)[0])).toContain('iep.errors.session_files.file_too_large');
    expect(button(page, 'common.retry')).toBeUndefined();

    await pick(page, 'Photo', film());
    page.http.expectOne(FILES).flush(...refusedWith('iep.session_files.file_type', 400));
    await page.render();
    expect(alertIn(uploads(page)[1])).toContain('iep.errors.session_files.file_type');
    await page.click(button(page, 'common.close', uploads(page)[0])!);
    expect(uploads(page)).toHaveLength(1);
  });

  it('sends several one after the other, and one can be taken back on its way', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film('a.mov'), film('b.mov'));
    const first = page.http.expectOne(FILES);
    expect(words(uploads(page)[1])).toContain(`${T}waits`);
    await page.click(button(page, 'common.cancel', uploads(page)[0])!);
    expect(first.cancelled).toBe(true);
    const second = page.http.expectOne(FILES);
    expect(((second.request.body as FormData).get('file') as File).name).toBe('b.mov');
  });

  it('reads the session again when one is taken back at the very end, because it can be there', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    const sent = page.http.expectOne(FILES);
    sent.event({ type: HttpEventType.UploadProgress, loaded: 120, total: 120 });
    await page.render();
    await page.click(button(page, 'common.cancel', uploads(page)[0])!);
    page.http.expectOne(SESSION).flush({ ...adding, files: [sessionFile('f1')] });
    await page.render();
    expect(uploads(page)).toHaveLength(0);
    expect(rows(page)).toHaveLength(1);
  });

  it('asks before the page is left while a file is not there yet', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    page.confirms.answer = false;
    await page.router.navigateByUrl('/iep/sessions');
    await page.render();
    expect(page.asked).toHaveLength(1);
    expect(page.router.url).toBe('/iep/sessions/x3');
  });

  it('keeps what was tapped while the file was on its way', async () => {
    const page = await openSession(adding);
    await pick(page, 'Video', film());
    await page.tap('Asks with two words', '7');
    page.http.expectOne(FILES).flush({ ...adding, files: [sessionFile('f1')] });
    await page.render();
    expect(page.result('Asks with two words')).toBe('7 / 10');
    await page.pass(2_000);
    expect(page.sent(page.save())).toEqual({ o1: 7 });
  });

  it('is not offered to who only reads the session', async () => {
    const page = await openSession({ ...complete, files: [sessionFile('f1')] });
    expect(card(page).querySelector('app-file-uploads')).toBeNull();
    expect(rows(page)[0].querySelectorAll('button')).toHaveLength(1);
  });
});

describe('the files that a session needs', () => {
  const needs = (isMissing: boolean) => [
    { id: null, kind: 'Audio' as const, isMissing, canRemove: false },
  ];

  it('are listed by kind, and one that is missing is named at the signature', async () => {
    const page = await openSession({ ...adding, requiredFiles: needs(true) });
    expect(words(card(page).querySelector('.needed li'))).toBe(`${T}kinds.Audio ${T}missing`);
    await page.tap('Asks with two words', '7');
    await page.click(page.el.querySelector<HTMLElement>('.finish'));
    await page.pass(200);
    expect(words(dialog()!.querySelector('.missing li'))).toBe(
      `iep.record.gaps.File ${T}kinds.Audio`,
    );
    await page.click(page.button('iep.record.finish.sign', dialog()!));
    await page.click(page.button('iep.record.finish.completeNow', dialog()!));
    for (let i = 0; i < 40 && dialog(); i++) await page.pass(50);
    expect(document.activeElement).toBe(card(page).querySelector('h2'));
  });

  it('are there once one of the kind arrived, and the session waits for "Save and complete"', async () => {
    const incomplete: IepSessionRecord = {
      ...adding,
      ...{ status: 'Incomplete', runningSince: null },
      board: complete.board.map((o) => ({ ...o, canRecord: true })),
      requiredFiles: needs(true),
    };
    const page = await openSession(incomplete);
    await pick(page, 'Audio', new File(['x'], 'a.m4a'));
    const files = [sessionFile('f1', { kind: 'Audio' })];
    page.http.expectOne(FILES).flush({ ...incomplete, files, requiredFiles: needs(false) });
    await page.render();
    expect(words(card(page).querySelector('.needed li'))).toBe(`${T}kinds.Audio ${T}there`);
    expect(page.el.textContent).toContain('iep.record.readyToComplete');
    expect(page.title()).toBe('iep.record.titles.Incomplete');
  });

  it('a Supervisor asks for one in this session, also before the start, and takes that back', async () => {
    const page = await openSession({ ...planned, canStart: false, canRequireFile: true });
    const group = card(page).querySelector('[aria-labelledby=require-file-x3]')!;
    await page.click(button(page, `${T}kinds.Video`, group)!);
    const sent = page.http.expectOne(`${SESSION}/required-files`);
    expect(sent.request.body).toEqual({ fileKind: 'Video' });
    const required = { id: 'r1', kind: 'Video' as const, isMissing: true, canRemove: true };
    sent.flush({ ...planned, canRequireFile: true, requiredFiles: [required] });
    await page.render();
    await page.click(button(page, `${T}stopRequiring`)!);
    const back = page.http.expectOne(`${SESSION}/required-files/r1`);
    expect(back.request.method).toBe('DELETE');
    back.flush({ ...planned, canRequireFile: true });
    await page.render();
    expect(card(page).querySelector('.needed')).toBeNull();
  });
});

describe('removing a file', () => {
  /** What was written stays until the answer is there. */
  async function cancelWaits(page: OpenedSession) {
    button(page, 'common.cancel', card(page))!.focus();
    expectFocusWaitsOn('common.cancel');
    await page.click(button(page, 'common.cancel', card(page))!);
    expect(card(page).querySelector('.form')).not.toBeNull();
  }

  it('goes at once before the signature, after a question', async () => {
    const files = [sessionFile('f1', { canRemove: true })];
    const page = await openSession({ ...adding, files });
    page.confirms.answer = false;
    await page.click(button(page, `${T}remove`)!);
    page.http.expectNone(`${FILES}/f1/remove`);
    page.confirms.answer = true;
    await page.click(button(page, `${T}remove`)!);
    const sent = page.http.expectOne(`${FILES}/f1/remove`);
    expect(sent.request.body).toEqual({ reason: null });
    sent.flush(adding);
    await page.render();
    expect(rows(page)).toHaveLength(0);
  });

  const signed = (extra: Partial<IepSessionRecord> = {}): IepSessionRecord => ({
    ...complete,
    files: [sessionFile('f1', { canRemove: true, removalNeeds: 'Decision' })],
    ...extra,
  });

  it('is proposed with a reason once the session is signed, and the file stays', async () => {
    const page = await openSession(signed());
    await page.click(button(page, `${T}propose`)!);
    expect(words(card(page).querySelector('.form'))).toContain(`${T}staysUntil`);
    await page.click(button(page, `${T}propose`, card(page).querySelector('.form')!)!);
    page.http.expectNone(`${FILES}/f1/remove`);
    await write(page, ' The wrong child is in it ');
    await page.click(button(page, `${T}propose`, card(page).querySelector('.form')!)!);
    const sent = page.http.expectOne(`${FILES}/f1/remove`);
    expect(sent.request.body).toEqual({ reason: 'The wrong child is in it' });
    await cancelWaits(page);
    sent.flush(signed({ files: [sessionFile('f1')], fileRemovals: [removal] }));
    await page.render();
    expect(words(rows(page)[0])).toContain(`${T}removalWaits`);
    expect(words(rows(page)[0])).toContain('The wrong child is in it');
    expect(button(page, `${T}accept`)).toBeUndefined();
  });

  const removed = {
    ...{ ...removal, status: 'Accepted' as const },
    ...{ decidedBy: mona, decidedAt: '2026-04-07T09:00:00Z' },
  };
  const toDecide = signed({
    // A Supervisor could remove it too, which would accept the proposal.
    files: [sessionFile('f1', { canRemove: true })],
    fileRemovals: [{ ...removal, canDecide: true }],
    canSetGuardianView: true,
  });

  it('is accepted by a Supervisor, and what is left says who, when and why', async () => {
    const page = await openSession(toDecide);
    expect(button(page, `${T}remove`)).toBeUndefined();
    page.confirms.answer = false;
    await page.click(button(page, `${T}accept`)!);
    page.http.expectNone(`${SESSION}/file-removals/m1/accept`);
    expect(page.asked[0]).toMatchObject({ danger: true, params: { name: 'f1.png' } });
    page.confirms.answer = true;
    await page.click(button(page, `${T}accept`)!);
    page.http.expectOne(`${SESSION}/file-removals/m1/accept`).flush({
      ...{ ...complete, canSetGuardianView: true },
      fileRemovals: [{ ...removed, fileName: 'f1.png' }],
    });
    await page.render();
    expect(rows(page)).toHaveLength(0);
    const past = words(card(page).querySelector('app-past-removals'))!;
    for (const text of [`${T}outcomes.Accepted`, `${T}kinds.Photo`, 'The wrong child is in it'])
      expect(past).toContain(text);
    expect(past).toContain('iep.record.changes.decidedBy Mona');

    // The Supervisor still opens it from there, and sees who did.
    const stored = card(page).querySelector('app-past-removals app-stored-file')!;
    page.http.expectNone(`${FILES}/f1`);
    await page.click(stored.querySelector<HTMLElement>('.link-button')!);
    expect(words(stored.querySelector('.link-button'))).toContain('f1.png');
    expect(page.http.expectOne(`${FILES}/f1`).request.responseType).toBe('blob');
    await page.click(button(page, 'common.files.openings.show')!);
    page.http
      .expectOne(`${FILES}/f1/openings`)
      .flush([{ openedBy: mona, openedAt: '2026-04-07T08:30:00Z' }]);
    await page.render();
    expect(words(dialog())).toContain('Mona');
  });

  it('leaves a record without a name or a link when its content is gone, with the log for a Supervisor', async () => {
    const page = await openSession({
      ...{ ...complete, canSetGuardianView: true },
      fileRemovals: [removed],
    });
    expect(card(page).querySelector('app-past-removals app-stored-file')).toBeNull();
    await page.click(button(page, 'common.files.openings.show')!);
    page.http.expectOne(`${FILES}/f1/openings`).flush([]);
  });

  it('leaves the care team the record alone', async () => {
    const page = await openSession({ ...complete, fileRemovals: [removed] });
    const past = card(page).querySelector('app-past-removals')!;
    expect(words(past)).toContain(`${T}outcomes.Accepted`);
    expect(past.querySelector('button')).toBeNull();
  });

  it('that the end of the IEP rejected says that the system did it', async () => {
    const page = await openSession({
      ...{ ...complete, files: [sessionFile('f1')] },
      fileRemovals: [
        {
          ...{ ...removal, status: 'Rejected', rejectCode: 'IepEnded' },
          decidedAt: '2026-04-07T09:00:00Z',
        },
      ],
    });
    const past = words(card(page).querySelector('app-past-removals'))!;
    expect(past).toContain('iep.history.bySystem · 07/04/2026 12:00');
    expect(past).toContain('iep.rejectCodes.IepEnded');
  });

  it('is rejected with a reason, and says when somebody was faster', async () => {
    const page = await openSession(toDecide);
    await page.click(button(page, `${T}keep`)!);
    await write(page, 'It is the right one');
    await page.click(button(page, `${T}keep`)!);
    const sent = page.http.expectOne(`${SESSION}/file-removals/m1/reject`);
    expect(sent.request.body).toEqual({ reason: 'It is the right one' });
    await cancelWaits(page);
    sent.flush(...refusedWith('iep.session_files.removal_not_waiting'));
    await page.render();
    expect(alertIn(rows(page)[0])).toBe('iep.errors.session_files.removal_not_waiting');
  });

  it('of a file added after the signature is marked as such', async () => {
    const files = [sessionFile('f1'), sessionFile('f2', { isAddedAfterSigning: true })];
    const page = await openSession({ ...complete, files });
    expect(rows(page).map((r) => words(r)!.includes(`${T}afterSigning`))).toEqual([false, true]);
  });
});

describe('a file and the guardian', () => {
  const shows: IepSessionRecord = {
    ...{ ...complete, canSetGuardianView: true, isReadByGuardian: true },
    files: [sessionFile('f1', { canShow: true })],
  };

  it('is shown and hidden by a Supervisor, one at a time', async () => {
    const page = await openSession(shows);
    expect(card(page).textContent).toContain(`${T}guardianHint`);
    await page.click(button(page, `${T}show`)!);
    const sent = page.http.expectOne(`${FILES}/f1/guardian-view`);
    expect([sent.request.method, sent.request.body]).toEqual(['PUT', { isShown: true }]);
    const files = [{ ...shows.files[0], isShownToGuardian: true }];
    sent.flush({ ...shows, files });
    await page.render();
    expect(words(rows(page)[0].querySelector('app-tag'))).toBe(`${T}shown`);
    await page.click(button(page, `${T}hide`)!);
    const back = page.http.expectOne(`${FILES}/f1/guardian-view`);
    expect(back.request.body).toEqual({ isShown: false });
  });

  it('is never shown when the session was held in a group, and the page says why', async () => {
    const page = await openSession({ ...shows, files: [sessionFile('f1')], areFilesOfGroup: true });
    expect(button(page, `${T}show`)).toBeUndefined();
    expect(card(page).textContent).toContain(`${T}ofGroup`);
    expect(card(page).textContent).not.toContain(`${T}guardianHint`);
  });

  it('is opened only when somebody asks, and a Supervisor sees who opened it', async () => {
    const page = await openSession(shows);
    page.http.expectNone(`${FILES}/f1`);
    await page.click(button(page, 'common.files.openings.show')!);
    page.http
      .expectOne(`${FILES}/f1/openings`)
      .flush([{ openedBy: mona, openedAt: '2026-04-07T09:00:00Z' }]);
    await page.render();
    expect(words(dialog())).toContain('Mona');
  });
});
