import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { catalogRoutes } from '../catalog.routes';
import { ChecklistFileProblem, ChecklistFileRow } from '../data-access/checklists.api';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';
// The routes load these pages on their first use: loaded with this file, that is not in the time of a test.
import './checklist-load-page';
import '@shared/definitions-ui';
import { canBePressed, expectFocusOn, expectFocusWaitsOn, whyNot } from '@shared/testing';

const API = '/api/v1/catalog';
const CHECKLISTS = `${API}/checklists`;
const RULE = { percent: 80, sessions: 3, consecutive: true };
const speech = summary('slt', 'discipline');
const early = summary('r1', 'age_range');

const open = (url: string, permissions = MAINTAINER) =>
  openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], permissions);
type Page = Awaited<ReturnType<typeof open>>;

const row = (n: number, extra: Partial<ChecklistFileRow> = {}): ChecklistFileRow => ({
  row: n,
  section: { ar: 'الاستماع', en: 'Listening' },
  ageRangeText: '12-24',
  ageFromMonths: 12,
  ageToMonths: 24,
  item: { ar: `بند ${n}`, en: `Item ${n}` },
  skillAreaText: 'TALK',
  skillArea: { id: 't', code: 'TALK', nameAr: 'التحدث', nameEn: 'Talking' },
  goal: { ar: 'يفهم', en: 'Understands' },
  strategyText: null,
  strategy: null,
  homeActivity: null,
  ...extra,
});
const problem = (
  n: number | null,
  column: ChecklistFileProblem['column'],
  code: string,
): ChecklistFileProblem => ({ row: n, column, code });
const previewOf = (
  rows: ChecklistFileRow[],
  errors: ChecklistFileProblem[] = [],
  notices: ChecklistFileProblem[] = [],
) => ({ canConfirm: !errors.length, rows, errors, notices });
const UNKNOWN_AREA = 'catalog.checklist_file.skill_area_unknown';

const checklist = (extra: Record<string, unknown> = {}) => ({
  ...detailsOf('c1', 'checklist', {
    attributes: { discipline: 'slt', masteryRule: RULE },
    references: { discipline: [speech] },
    links: { ageRanges: [early] },
  }),
  currentVersion: 2,
  currentVersionIsUsed: false,
  sections: [],
  ...extra,
});

const xlsx = (name = 'speech.xlsx', content = 'content') => new File([content], name);

async function screen(page: Page) {
  /** Reads the file, answers the names of what is chosen, and shows it all. */
  const answer = async () => {
    for (let i = 0; i < 3; i++) {
      await page.tick();
      page.http
        .match((r) => r.url.endsWith('/lookup') && !!r.params.get('ids'))
        .forEach((r) =>
          r.flush([speech, early].filter((e) => r.request.params.get('ids')!.includes(e.id))),
        );
    }
    await page.tick();
  };
  await answer();
  const button = (name: string) => page.el.querySelector<HTMLButtonElement>(`button.${name}`)!;
  const click = async (name: string) => {
    button(name).click();
    await answer();
  };
  const choose = async (file: File) => {
    const input = page.el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await answer();
  };
  const drag = async (type: string, files: File[] = []) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { dataTransfer: { files }, relatedTarget: null });
    page.el.querySelector('.drop')!.dispatchEvent(event);
    await answer();
    return event;
  };
  const request = (url: string) => page.http.expectOne((r) => r.method === 'POST' && r.url === url);
  return {
    ...page,
    answer,
    button,
    click,
    choose,
    drag,
    fill: async () => {
      page.type('code', 'SPEECH');
      page.type('nameAr', 'قائمة النطق');
      page.type('nameEn', 'Speech checklist');
      page.type('attr-masteryRule-percent', '80');
      page.type('attr-masteryRule', '3');
      const picker = page.harness.fixture.debugElement
        .queryAll(By.css('app-definition-picker'))
        .find((p) => p.componentInstance.inputId() === 'attr-discipline')!.componentInstance;
      picker.selected.set([speech]);
      picker.emit();
      await answer();
    },
    previewing: (base = CHECKLISTS) => request(`${base}/load/preview`),
    loading: (base = CHECKLISTS) => request(`${base}/load`),
    status: () => page.el.querySelector('.bar [role="status"]')!.textContent!.trim(),
    value: (id: string) => page.el.querySelector<HTMLInputElement>(`[id="${id}"]`)!.value,
    rows: () =>
      [...page.el.querySelectorAll<HTMLElement>('tr[data-row]')].map((r) => r.dataset['row']),
    text: (selector: string) => page.el.querySelector(selector)?.textContent ?? '',
  };
}

const openNew = async () => screen(await open('/catalog/checklists/load'));
async function openVersion(extra = {}) {
  const page = await open('/catalog/checklists/c1/load');
  page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist(extra));
  return screen(page);
}
const sent = (body: unknown) => {
  const form = body as FormData;
  return {
    file: form.get('file') as File,
    checklist: JSON.parse(form.get('checklist') as string),
  };
};
const refusal = (status: number) => ({ status, statusText: 'Refused' });
/** The page that is opened is loaded on its first use, which can take a moment. */
const arriveAt = (url: string) =>
  vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(url), { timeout: 4000 });

describe('loading a new checklist from a file', () => {
  it('checks the file with the fields, and shows it', async () => {
    const page = await openNew();
    await page.fill();
    expect(whyNot(page.button('confirm'))).toContain('status.noFile');
    await page.choose(xlsx());

    const preview = page.previewing();
    const body = sent(preview.request.body);
    expect(body.file.name).toBe('speech.xlsx');
    expect(await body.file.text()).toBe('content');
    expect(body.checklist).toEqual({
      code: 'SPEECH',
      nameAr: 'قائمة النطق',
      nameEn: 'Speech checklist',
      descriptionAr: null,
      descriptionEn: null,
      attributes: { discipline: 'slt', masteryRule: RULE },
      links: { ageRanges: [] },
    });
    preview.flush(previewOf([row(2), row(3)]));
    await page.answer();
    expect(page.rows()).toEqual(['2', '3']);
    expect(page.text('tr[data-row="2"]')).toContain('بند 2');
    expect(page.text('tr[data-row="2"]')).toContain('12–24');
    expect(page.text('tr[data-row="2"]')).toContain('التحدث');
    expect(page.status()).toContain('status.ready');
  });

  it('is loaded once, and "Load" keeps the focus when it is refused', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    page.previewing().flush(previewOf([row(2)]));
    await page.answer();
    page.button('confirm').focus();
    await page.click('confirm');
    expectFocusWaitsOn('load.confirm');
    expect(canBePressed(page.button('check'))).toBe(false);
    expect(canBePressed(page.button('choose'))).toBe(false);
    await page.click('confirm');
    page.loading().flush(null, refusal(503));
    await page.answer();
    expect(canBePressed(expectFocusOn('load.confirm'))).toBe(true);
  });

  it('loads what was checked once it is confirmed, and opens the items', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    const preview = page.previewing();
    const checked = sent(preview.request.body).checklist;
    preview.flush(previewOf([row(2), row(3)]));
    await page.answer();

    await page.click('confirm');
    const load = page.loading();
    expect(load.request.headers.has('If-Match')).toBe(false);
    expect(sent(load.request.body).checklist).toEqual(checked);
    load.flush(checklist(), { status: 201, statusText: 'Created' });
    await page.answer();
    await arriveAt('/catalog/checklists/c1?tab=items');
    await page.answer();
    page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist());
    await page.answer();
    expect(page.text('[role="tab"][aria-selected="true"]')).toContain('catalog.checklists.items');
  });

  it('keeps a file that is chosen before the fields are complete, and says what to do', async () => {
    const page = await openNew();
    await page.choose(xlsx());
    page.http.expectNone(`${CHECKLISTS}/load/preview`);
    expect(page.text('.bar [role="alert"]')).toContain('load.fieldsFirst');
    expect(page.text('app-checklist-fields')).toContain('validation.required');
    expect(page.text('.name')).toBe('speech.xlsx');
    await page.fill();
    await page.click('check');
    expect(sent(page.previewing().request.body).file.name).toBe('speech.xlsx');
  });

  it('cannot confirm a file with errors, and takes the fixed file without losing the fields', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    page
      .previewing()
      .flush(
        previewOf(
          [row(2), row(3, { skillArea: null, skillAreaText: 'Speach' })],
          [problem(3, 'skillArea', UNKNOWN_AREA)],
        ),
      );
    await page.answer();
    expect(whyNot(page.button('confirm'))).toContain('status.errors');
    expect(page.status()).toContain('status.errors');
    const error = page.text('.errors li');
    expect(error).toContain('load.row');
    expect(error).toContain('load.columns.skillArea');
    expect(error).toContain('errors.checklist_file.skill_area_unknown');
    expect(page.text('tr[data-row="3"] .wrong')).toContain('Speach');

    await page.choose(xlsx('speech.xlsx', 'fixed'));
    expect(page.rows()).toEqual([]);
    const again = page.previewing();
    expect(await sent(again.request.body).file.text()).toBe('fixed');
    expect(page.value('nameEn')).toBe('Speech checklist');
    again.flush(previewOf([row(2), row(3)]));
    await page.answer();
    expect(canBePressed(page.button('confirm'))).toBe(true);
  });

  it('tells the notices apart from the errors, and lets them be', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    const notices = [2, 3, 4].map((n) =>
      problem(n, 'itemEn', 'catalog.checklist_file.english_missing'),
    );
    page.previewing().flush(previewOf([row(2), row(3), row(4)], [], notices));
    await page.answer();
    expect(page.el.querySelector('.errors')).toBeNull();
    expect(page.el.querySelectorAll('.notices li')).toHaveLength(1);
    expect(page.text('.notices li')).toContain('2–4');
    expect(canBePressed(page.button('confirm'))).toBe(true);
  });

  it('shows what is wrong with a file that has no rows to show', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx('notes.txt'));
    page
      .previewing()
      .flush(previewOf([], [problem(null, null, 'catalog.checklist_file.not_xlsx')]));
    await page.answer();
    expect(page.text('.errors li')).toContain('errors.checklist_file.not_xlsx');
    expect(page.el.querySelector('.errors li button')).toBeNull();
    expect(page.el.querySelector('app-checklist-load-preview table')).toBeNull();
  });

  it('takes a file that is dropped, and one only', async () => {
    const page = await openNew();
    await page.fill();
    expect((await page.drag('dragover')).defaultPrevented).toBe(true);
    expect(page.el.querySelector('.drop.over')).not.toBeNull();
    await page.drag('drop', [xlsx('a.xlsx'), xlsx('b.xlsx')]);
    expect(page.el.querySelector('.drop.over')).toBeNull();
    expect(page.text('.file-error')).toContain('load.oneFile');
    await page.drag('drop', [xlsx('a.xlsx')]);
    expect(sent(page.previewing().request.body).file.name).toBe('a.xlsx');
    expect(page.el.querySelector('.file-error')).toBeNull();
  });

  it('does not send a file that is too large, nor one that cannot be read', async () => {
    const page = await openNew();
    await page.fill();
    const large = xlsx('large.xlsx');
    Object.defineProperty(large, 'size', { value: 2 * 1024 * 1024 + 1 });
    await page.choose(large);
    expect(page.text('.file-error')).toContain('checklist_file.too_large');
    expect(whyNot(page.button('check'))).toContain('checklist_file.too_large');

    const locked = xlsx('locked.xlsx');
    locked.arrayBuffer = () => Promise.reject(new Error('locked'));
    await page.choose(locked);
    expect(page.text('.file-error')).toContain('load.unreadable');
    page.http.expectNone(`${CHECKLISTS}/load/preview`);
  });

  it('forgets the check of a file once another is chosen', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx('a.xlsx'));
    const first = page.previewing();
    await page.choose(xlsx('b.xlsx'));
    expect(first.cancelled).toBe(true);
    page.previewing().flush(previewOf([row(2)]));
    await page.answer();
    expect(page.rows()).toEqual(['2']);
  });

  it('downloads the empty template, and says when it could not', async () => {
    const url = vi.fn(() => 'blob:template');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() }));
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const page = await openNew();
    await page.click('template');
    page.http.expectOne(`${CHECKLISTS}/template`).flush(new Blob(['x']));
    await page.answer();
    expect(url).toHaveBeenCalled();
    expect(names).toEqual(['checklist-template.xlsx']);

    await page.click('template');
    page.http.expectOne(`${CHECKLISTS}/template`).flush(new Blob(), refusal(503));
    await page.answer();
    expect(page.el.textContent).toContain('load.templateFailed');
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('loading a new version from a file', () => {
  const VERSION = `${CHECKLISTS}/c1`;

  it('starts from the fields as they are, and says that earlier versions stay', async () => {
    const page = await openVersion({ currentVersionIsUsed: true });
    expect(page.text('.version-note')).toContain('load.makesVersion');
    expect(page.value('nameEn')).toBe('c1 en');
    expect(page.value('attr-masteryRule-percent')).toBe('80');
    expect(page.el.querySelectorAll('mat-chip-row')).toHaveLength(1);
    expect(page.el.querySelector<HTMLInputElement>('[id="code"]')!.disabled).toBe(true);
    expect(page.el.querySelector<HTMLInputElement>('[id="attr-discipline"]')!.disabled).toBe(true);

    await page.choose(xlsx());
    const preview = page.previewing(VERSION);
    const { checklist: fields } = sent(preview.request.body);
    expect(fields).not.toHaveProperty('code');
    expect(fields).toMatchObject({
      attributes: { discipline: 'slt', masteryRule: RULE },
      links: { ageRanges: ['r1'] },
    });
    preview.flush(previewOf([row(2)]));
    await page.answer();
    await page.click('confirm');
    const load = page.loading(VERSION);
    expect(load.request.headers.get('If-Match')).toBe('"7"');
    load.flush(checklist({ currentVersion: 3 }));
    await page.answer();
    await arriveAt('/catalog/checklists/c1?tab=items');
  });

  it('keeps everything when someone else changed it, then checks the file against the latest', async () => {
    const page = await openVersion();
    page.type('nameEn', 'Mine');
    await page.choose(xlsx());
    page.previewing(VERSION).flush(previewOf([row(2)]));
    await page.answer();
    await page.click('confirm');
    page.loading(VERSION).flush({ code: 'common.concurrency_conflict' }, refusal(409));
    await page.answer();
    expect(page.text('.bar [role="alert"]')).toContain('load.conflict');
    expect(page.value('nameEn')).toBe('Mine');
    expect(whyNot(page.button('confirm'))).toContain('load.conflict');

    await page.click('reload');
    page.http.expectOne(VERSION).flush(checklist({ nameEn: 'Theirs', version: 8 }));
    await page.answer();
    expect(page.value('nameEn')).toBe('Theirs');
    page.previewing(VERSION).flush(previewOf([row(2)]));
    await page.answer();
    await page.click('confirm');
    expect(page.loading(VERSION).request.headers.get('If-Match')).toBe('"8"');
  });

  it('never offers an empty form for a checklist that could not be read', async () => {
    const page = await open('/catalog/checklists/c1/load');
    page.http.expectOne(VERSION).flush(null, refusal(503));
    await page.tick();
    expect(page.el.querySelector('form')).toBeNull();
    page.el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    page.http.expectOne(VERSION).flush(checklist());
    await page.tick();
    expect(page.el.querySelector('form')).not.toBeNull();
  });
});

describe('what the API refuses of a load', () => {
  async function checked() {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    page.previewing().flush(previewOf([row(2)]));
    await page.answer();
    await page.click('confirm');
    return page;
  }

  it('shows the file as it reads now, when the catalog changed since the preview', async () => {
    const page = await checked();
    page.loading().flush(
      {
        code: 'catalog.checklists.file_has_errors',
        preview: previewOf([row(2)], [problem(2, 'itemAr', 'catalog.skill_items.name_taken')]),
      },
      refusal(400),
    );
    await page.answer();
    expect(page.text('.bar [role="alert"]')).toContain('errors.checklists.file_has_errors');
    expect(page.text('.errors li')).toContain('errors.checklist_file.item_exists');
    expect(whyNot(page.button('confirm'))).toContain('status.errors');
    expect(page.value('nameEn')).toBe('Speech checklist');
  });

  it('puts field errors on their fields, and those of the file at the file', async () => {
    const page = await checked();
    page.loading().flush(
      {
        code: 'validation.failed',
        errors: [
          { field: 'attributes.discipline', code: 'validation.reference_inactive' },
          { field: 'links.ageRanges', code: 'validation.reference_not_found' },
          { field: 'file', code: 'validation.required' },
        ],
      },
      refusal(400),
    );
    await page.answer();
    const fields = [...page.el.querySelectorAll('app-checklist-fields .error')].map((e) =>
      e.textContent!.trim(),
    );
    expect(fields).toEqual(['validation.reference_inactive', 'validation.reference_not_found']);
    expect(page.text('.file-error')).toContain('validation.required');
    // Nothing else is needed than the field: the file was right.
    await page.click('confirm');
    page.loading();
  });

  it('puts a code that is taken on the code, already in the preview', async () => {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    page.previewing().flush({ code: 'catalog.checklists.code_taken' }, refusal(409));
    await page.answer();
    expect(page.text('app-checklist-fields .error')).toContain('definitions.errors.code_taken');
    page.type('code', 'SPEECH-2');
    await page.click('check');
    expect(sent(page.previewing().request.body).checklist.code).toBe('SPEECH-2');
  });

  it('shows an error of a field that cannot be changed in the bar', async () => {
    const page = await openVersion({ currentVersionIsUsed: true });
    await page.choose(xlsx());
    page.previewing(`${CHECKLISTS}/c1`).flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'attributes.discipline', code: 'validation.reference_inactive' }],
      },
      refusal(400),
    );
    await page.answer();
    expect(page.text('.bar [role="alert"]')).toContain('validation.reference_inactive');
  });

  it('can be tried again when the service was away', async () => {
    const page = await checked();
    page.loading().flush(null, refusal(503));
    await page.answer();
    expect(page.rows()).toEqual(['2']);
    await page.click('confirm');
    page.loading().flush(null, refusal(413));
    await page.answer();
    expect(page.text('.file-error')).toContain('checklist_file.too_large');
  });
});

describe('a long file', () => {
  async function long(errors: ChecklistFileProblem[]) {
    const page = await openNew();
    await page.fill();
    await page.choose(xlsx());
    const rows = Array.from({ length: 133 }, (_, i) => row(i + 2));
    page.previewing().flush(previewOf(rows, errors));
    await page.answer();
    return page;
  }

  it('shows 133 rows', async () => {
    const page = await long([]);
    expect(page.rows()).toHaveLength(133);
    expect(page.el.querySelector('.only')).toBeNull();
  });

  it('leads from an error to its row, and shows the rows with errors only', async () => {
    const errors = Array.from({ length: 100 }, (_, i) => i + 20).flatMap((n) => [
      problem(n, 'skillArea', UNKNOWN_AREA),
      problem(n, 'goalAr', 'validation.required'),
    ]);
    const page = await long(errors);
    expect(page.el.querySelectorAll('.errors li')).toHaveLength(200);

    const go = page.el.querySelectorAll<HTMLButtonElement>('.errors .go')[199];
    go.click();
    expect((document.activeElement as HTMLElement).dataset['row']).toBe('119');

    page.el.querySelector<HTMLInputElement>('.only input')!.click();
    await page.answer();
    expect(page.rows()).toHaveLength(100);
    expect(page.rows()[0]).toBe('20');
    go.click();
    expect((document.activeElement as HTMLElement).dataset['row']).toBe('119');
  });
});

describe('leaving a load', () => {
  const dialog = () => document.querySelector('mat-dialog-container');
  const cancel = async (page: Page) => {
    page.el.querySelector<HTMLElement>('.actions a')!.click();
    await page.tick();
  };

  it('asks nothing before anything was filled in', async () => {
    const page = await openNew();
    await cancel(page);
    expect(dialog()).toBeNull();
    await arriveAt('/catalog/checklists');
  });

  it('asks while a preview is open', async () => {
    const page = await openVersion();
    await page.choose(xlsx());
    page.previewing(`${CHECKLISTS}/c1`).flush(previewOf([row(2)]));
    await page.answer();
    const closing = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(closing);
    expect(closing.defaultPrevented).toBe(true);
    await cancel(page);
    expect(dialog()!.textContent).toContain('common.unsavedTitle');
    await page.accept();
    await arriveAt('/catalog/checklists/c1');
  });
});

describe('the ways to a load', () => {
  it.each([
    [MAINTAINER, true],
    [READER, false],
  ])('stand beside "new" and "edit", for a maintainer only', async (permissions, offered) => {
    const page = await open('/catalog/checklists', permissions);
    const request = await page.requestTo(CHECKLISTS);
    request.flush({ items: [listItem('c1', 'checklist')], page: 1, pageSize: 20, totalCount: 1 });
    await page.tick();
    expect(!!page.el.querySelector('a[href="/catalog/checklists/load"]')).toBe(offered);

    await TestBed.inject(Router).navigateByUrl('/catalog/checklists/c1');
    page.harness.detectChanges();
    page.http.expectOne(`${CHECKLISTS}/c1`).flush(checklist());
    await page.tick();
    expect(!!page.el.querySelector('a[href="/catalog/checklists/c1/load"]')).toBe(offered);
  });

  it.each(['load', 'c1/load'])('are closed to a reader: %s', async (path) => {
    const { el } = await open(`/catalog/checklists/${path}`, READER);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('forbidden');
  });
});
