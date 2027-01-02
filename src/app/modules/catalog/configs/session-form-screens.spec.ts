import { By } from '@angular/platform-browser';
import { DefinitionSummary } from '@shared';
import { catalogRoutes } from '../catalog.routes';
import {
  MAINTAINER,
  READER,
  detailsOf,
  listItem,
  openCatalog,
  summary,
} from '../testing/open-catalog';

const API = '/api/v1/catalog';
const FORMS = `${API}/session-forms`;
const open = (url: string, permissions: string[]) =>
  openCatalog(url, [{ path: 'catalog', children: catalogRoutes }], permissions);
type Page = Awaited<ReturnType<typeof open>>;

const slept = {
  id: 'q1',
  text: { ar: 'هل نام جيدًا؟', en: 'Slept well?' },
  timing: 'BeforeSession',
  required: true,
};
const helped = {
  id: 'q2',
  text: { ar: 'ما الذي ساعده؟', en: 'What helped?' },
  timing: 'DuringOrAfterSession',
  required: false,
};
const video = { id: 'a1', fileKind: 'Video' };
const report = { id: 'a2', fileKind: 'ReportFile' };

const speech = summary('slt', 'discipline');
const autism = summary('asd', 'medical_category');
const rett = summary('rett', 'medical_diagnosis');
const NAMES: DefinitionSummary[] = [speech, autism, rett];

/** The seeded shared default form: the one form without a discipline. */
const DEFAULT = { questions: [], requiredAttachments: [] };

const errorsIn = (page: Page) =>
  [...page.el.querySelectorAll('.error')].map((e) => e.textContent!.trim());

async function render(page: Page) {
  page.harness.detectChanges();
  await page.harness.fixture.whenStable();
  page.harness.detectChanges();
}

/** Answers the lookups that name chosen entries. */
async function nameChosen(page: Page) {
  await render(page);
  for (const request of page.http.match(
    (r) => r.url.endsWith('/lookup') && !!r.params.get('ids'),
  )) {
    const ids = request.request.params.get('ids')!.split(',');
    request.flush(NAMES.filter((n) => ids.includes(n.id)));
  }
  await render(page);
}

const picker = (page: Page, type: string) =>
  page.harness.fixture.debugElement
    .queryAll(By.css('app-definition-picker'))
    .find((p) => p.componentInstance.type() === type)?.componentInstance;

async function pick(page: Page, type: string, id: string | null) {
  picker(page, type).onChange(id);
  await render(page);
}

const form = (page: Page) => {
  const cards = () => [...page.el.querySelectorAll<HTMLElement>('.question')];
  const press = async (within: Element, label: string) => {
    within.querySelector<HTMLButtonElement>(`button[aria-label*="${label}"]`)!.click();
    await render(page);
  };
  return {
    cards,
    addQuestion: async () => {
      page.el.querySelector<HTMLButtonElement>('button.add-question')!.click();
      await render(page);
    },
    options: async (index: number) => {
      page.el
        .querySelector<HTMLElement>(
          `[id="attr-questions-${index}-timing"] .mat-mdc-select-trigger`,
        )!
        .click();
      await render(page);
      return [...document.querySelectorAll<HTMLElement>('mat-option')];
    },
    question: (index: number, label: string) => press(cards()[index], label),
    fileKinds: () =>
      [...page.el.querySelectorAll('.attachment')].map(
        (a) => /fileKinds\.(\w+)/.exec(a.textContent!)![1],
      ),
    addAttachment: async (kind: string) => {
      [...page.el.querySelectorAll<HTMLButtonElement>('button.add-attachment')]
        .find((b) => b.textContent!.includes(`fileKinds.${kind}`))!
        .click();
      await render(page);
    },
    removeAttachment: (index: number) =>
      press(page.el.querySelectorAll('.attachment')[index], 'common.remove'),
  };
};

async function create() {
  const page = await open('/catalog/session-forms/new', MAINTAINER);
  page.type('code', 'SPEECH');
  page.type('nameAr', 'نموذج النطق');
  page.type('nameEn', 'Speech form');
  const post = () =>
    page.http.expectOne((r) => r.method === 'POST' && r.url === FORMS).request.body;
  const refused = () => page.http.expectNone((r) => r.method === 'POST');
  return { ...page, ...form(page), post, refused };
}

async function edit(attributes: Record<string, unknown>) {
  const page = await open('/catalog/session-forms/f1/edit', MAINTAINER);
  page.http.expectOne(`${FORMS}/f1`).flush(detailsOf('f1', 'session_form', { attributes }));
  await nameChosen(page);
  const put = () => {
    page.submit();
    return page.http.expectOne((r) => r.method === 'PUT' && r.url === `${FORMS}/f1`);
  };
  return { ...page, ...form(page), put, sent: () => put().request.body.attributes };
}

/** The page of a form that is published as it is, on the tab with what it asks. */
async function details(attributes: Record<string, unknown>, permissions = READER) {
  const page = await open('/catalog/session-forms/f1', permissions);
  const references = Object.fromEntries(
    Object.entries(attributes).flatMap(([key, value]) => {
      const found = NAMES.filter((n) => n.id === value);
      return found.length ? [[key, found]] : [];
    }),
  );
  page.http
    .expectOne(`${FORMS}/f1`)
    .flush(detailsOf('f1', 'session_form', { attributes, references }));
  page.http.expectOne(`${FORMS}/f1/usage`).flush([]);
  await render(page);
  page.http.expectOne(`${FORMS}/f1/versions`).flush({
    hasUnpublishedChanges: false,
    activeIeps: 0,
    versions: [
      {
        number: 1,
        publishedAt: '2026-12-01T10:00:00Z',
        publishedByName: null,
        publishedByNameEn: null,
        reachesActiveIeps: true,
        appliedAt: null,
        appliedByName: null,
        appliedByNameEn: null,
        questions: attributes['questions'],
        requiredAttachments: attributes['requiredAttachments'],
      },
    ],
  });
  await render(page);
  return page;
}

async function openContent(page: Page) {
  [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')]
    .find((t) => t.textContent!.includes('sessionForms.content'))!
    .click();
  await render(page);
}

async function list(...forms: Record<string, unknown>[]) {
  const page = await open('/catalog/session-forms', READER);
  const flush = async () => {
    const request = await page.requestTo(FORMS);
    request.flush({
      items: forms.map((attributes, i) => listItem(`f${i}`, 'session_form', { attributes })),
      page: 1,
      pageSize: 20,
      totalCount: forms.length,
    });
    await nameChosen(page);
    return request.request.params;
  };
  await flush();
  const rows = () => [...page.el.querySelectorAll('tbody tr')].map((r) => r.textContent!);
  return { ...page, flush, rows };
}

describe('the links of a session form', () => {
  it('saves a form of a discipline with no questions and no required attachments', async () => {
    const page = await create();
    await pick(page, 'catalog.discipline', 'slt');
    page.submit();
    expect(page.post()).toMatchObject({
      code: 'SPEECH',
      nameAr: 'نموذج النطق',
      nameEn: 'Speech form',
      attributes: { discipline: 'slt', questions: [], requiredAttachments: [] },
    });
  });

  it('asks a new form for its discipline', async () => {
    const page = await create();
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.refused();
  });

  it('takes a category or a diagnosis, never both', async () => {
    const page = await create();
    await pick(page, 'catalog.discipline', 'slt');
    await pick(page, 'catalog.medical_category', 'asd');
    expect(picker(page, 'catalog.medical_diagnosis')).toBeUndefined();

    await pick(page, 'catalog.medical_category', null);
    await pick(page, 'catalog.medical_diagnosis', 'rett');
    expect(picker(page, 'catalog.medical_category')).toBeUndefined();
    page.submit();
    expect(page.post().attributes).toEqual({
      discipline: 'slt',
      diagnosis: 'rett',
      questions: [],
      requiredAttachments: [],
    });
  });

  it('takes the category or diagnosis away again', async () => {
    const page = await edit({ ...DEFAULT, discipline: 'slt', category: 'asd' });
    await pick(page, 'catalog.medical_category', null);
    expect(page.sent()).toEqual({ ...DEFAULT, discipline: 'slt' });
  });

  it('does not let a form lose its discipline', async () => {
    const page = await edit({ ...DEFAULT, discipline: 'slt' });
    await pick(page, 'catalog.discipline', null);
    page.submit();
    expect(errorsIn(page)).toEqual(['validation.required']);
    page.http.expectNone((r) => r.method === 'PUT');
  });
});

describe('the shared default form', () => {
  it('is named as such in the list, among the forms of the disciplines', async () => {
    const { rows } = await list(DEFAULT, { ...DEFAULT, discipline: 'slt', diagnosis: 'rett' });
    expect(rows()[0]).toContain('catalog.sessionForms.sharedDefault');
    expect(rows()[1]).toContain('slt en');
    expect(rows()[1]).toContain('rett en');
    expect(rows()[1]).not.toContain('sharedDefault');
  });

  it('is named as such on its page', async () => {
    const { el } = await details(DEFAULT);
    expect(el.querySelector('dl.fields')!.textContent).toContain(
      'catalog.sessionForms.sharedDefault',
    );
  });

  it('is edited without an offer to link it', async () => {
    const page = await edit({ ...DEFAULT, questions: [slept] });
    expect(page.el.querySelector('form')!.textContent).toContain(
      'catalog.sessionForms.sharedDefault',
    );
    expect(page.el.querySelector('app-definition-picker')).toBeNull();
    expect(page.sent()).toEqual({ ...DEFAULT, questions: [slept] });
  });

  it('is not offered links while it is still loading', async () => {
    const { el } = await open('/catalog/session-forms/f1/edit', MAINTAINER);
    expect(el.querySelector('app-definition-picker')).toBeNull();
  });
});

describe('the questions of a session form', () => {
  const withQuestions = (...questions: object[]) => ({
    ...DEFAULT,
    discipline: 'slt',
    questions,
  });

  it('are added with a text in both languages, a timing and a required mark', async () => {
    const page = await create();
    await pick(page, 'catalog.discipline', 'slt');
    await page.addQuestion();
    page.type('attr-questions-0-ar', ` ${slept.text.ar} `);
    page.type('attr-questions-0-en', slept.text.en);
    (await page.options(0)).find((o) => o.textContent!.includes('BeforeSession'))!.click();
    page.el.querySelector<HTMLInputElement>('[id="attr-questions-0-required-input"]')!.click();
    await render(page);
    page.submit();
    expect(page.post().attributes.questions).toEqual([
      { text: slept.text, timing: 'BeforeSession', required: true },
    ]);
  });

  it('have one of the two timings, and no other', async () => {
    const page = await create();
    await page.addQuestion();
    expect((await page.options(0)).map((o) => o.textContent!.trim())).toEqual([
      'catalog.values.questionTimings.BeforeSession',
      'catalog.values.questionTimings.DuringOrAfterSession',
    ]);
  });

  it.each([
    ['its Arabic text', { ...helped, text: { ar: ' ', en: 'What helped?' } }],
    ['its English text', { ...helped, text: { ar: 'ما الذي ساعده؟', en: '' } }],
    ['a timing', { ...helped, timing: null }],
  ])('are refused without %s, and the question is marked', async (_, question) => {
    const page = await edit(withQuestions(slept, question));
    page.submit();
    expect(errorsIn(page)).toEqual(['catalog.errors.session_forms.question_incomplete']);
    expect(page.cards().map((c) => c.classList.contains('invalid'))).toEqual([false, true]);
    page.http.expectNone((r) => r.method === 'PUT');
  });

  it('take at most 2000 characters in each language', async () => {
    const long = 'x'.repeat(2000);
    const page = await edit(withQuestions({ ...slept, text: { ar: long, en: long } }));
    page.type('attr-questions-0-en', long + 'x');
    page.submit();
    expect(errorsIn(page)).toEqual(['catalog.errors.session_forms.question_too_long']);
    page.type('attr-questions-0-en', long);
    expect(page.sent().questions[0].text.en).toHaveLength(2000);
  });

  it('are edited and reordered, each sent back whole with its id', async () => {
    const page = await edit(withQuestions(slept, helped));
    page.type('attr-questions-1-en', 'What helped most?');
    await page.question(1, 'definitions.order.up');
    expect(page.sent().questions).toEqual([
      { ...helped, text: { ...helped.text, en: 'What helped most?' } },
      slept,
    ]);
  });

  it('keep their ids next to a new question, which has none', async () => {
    const page = await edit(withQuestions(slept));
    await page.addQuestion();
    page.type('attr-questions-1-ar', helped.text.ar);
    page.type('attr-questions-1-en', helped.text.en);
    (await page.options(1)).find((o) => o.textContent!.includes('DuringOrAfter'))!.click();
    await render(page);
    await page.question(0, 'definitions.order.down');
    expect(page.sent().questions).toEqual([
      { text: helped.text, timing: helped.timing, required: false },
      slept,
    ]);
  });

  it('are removed, down to none', async () => {
    const page = await edit(withQuestions(slept, helped));
    await page.question(0, 'common.remove');
    await page.question(0, 'common.remove');
    expect(page.cards()).toHaveLength(0);
    expect(page.sent()).toEqual(withQuestions());
  });

  it('are 100 at most', async () => {
    const many = Array.from({ length: 99 }, (_, i) => ({ ...slept, id: `q${i}` }));
    const page = await edit(withQuestions(...many));
    await page.addQuestion();
    expect(page.cards()).toHaveLength(100);
    expect(page.el.querySelector('button.add-question')).toBeNull();
    expect(page.el.textContent).toContain('catalog.sessionForms.questionsFull');
  });

  it("mark the question of the API's error, until the next save", async () => {
    const page = await edit(withQuestions(slept, helped));
    page.put().flush(
      {
        code: 'validation.failed',
        errors: [{ field: 'attributes.questions[1].timing', code: 'validation.invalid' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await render(page);
    expect(errorsIn(page)).toEqual(['validation.invalid']);
    expect(page.cards().map((c) => c.classList.contains('invalid'))).toEqual([false, true]);
    expect(page.sent().questions).toHaveLength(2);
  });

  it('are read in order in both languages, with their timing and required mark', async () => {
    const page = await details(withQuestions(helped, slept));
    await openContent(page);
    const { el } = page;
    const read = [...el.querySelectorAll('app-session-questions-view li')].map((li) => ({
      texts: [...li.querySelectorAll('p')].map((p) => [p.lang, p.textContent!.trim()]),
      timing: /questionTimings\.(BeforeSession|DuringOrAfterSession)/.exec(li.textContent!)![1],
      required: li.textContent!.includes('catalog.sessionForms.required'),
    }));
    expect(read).toEqual(
      [helped, slept].map(({ text, timing, required }) => ({
        texts: [
          ['ar', text.ar],
          ['en', text.en],
        ],
        timing,
        required,
      })),
    );
  });
});

describe('the required attachments of a session form', () => {
  it('are each one of the four file kinds', async () => {
    const page = await create();
    await pick(page, 'catalog.discipline', 'slt');
    const kinds = ['Audio', 'Video', 'Photo', 'ReportFile'];
    expect(page.el.querySelectorAll('button.add-attachment')).toHaveLength(4);
    for (const kind of kinds) await page.addAttachment(kind);
    expect(page.fileKinds()).toEqual(kinds);
    page.submit();
    expect(page.post().attributes.requiredAttachments).toEqual(
      kinds.map((fileKind) => ({ fileKind })),
    );
  });

  it('are added and removed, the others sent back with their ids', async () => {
    const page = await edit({ ...DEFAULT, requiredAttachments: [video, report] });
    await page.addAttachment('Video');
    await page.removeAttachment(0);
    expect(page.sent()).toEqual({
      questions: [],
      requiredAttachments: [report, { fileKind: 'Video' }],
    });
  });

  it('are 20 at most', async () => {
    const many = Array.from({ length: 19 }, (_, i) => ({ ...video, id: `a${i}` }));
    const page = await edit({ ...DEFAULT, requiredAttachments: many });
    await page.addAttachment('Photo');
    expect(page.fileKinds()).toHaveLength(20);
    expect(page.el.querySelector('button.add-attachment')).toBeNull();
    expect(page.el.textContent).toContain('catalog.sessionForms.attachmentsFull');
  });

  it('are read with their file kinds', async () => {
    const page = await details({ ...DEFAULT, requiredAttachments: [video, report] });
    await openContent(page);
    const { el } = page;
    const read = [...el.querySelectorAll('app-session-attachments-view li')];
    expect(read.map((li) => li.textContent!.trim())).toEqual([
      'catalog.values.fileKinds.Video',
      'catalog.values.fileKinds.ReportFile',
    ]);
  });
});

describe('the session form page and list', () => {
  it('shows the links of a form, and says that it has no questions or attachments yet', async () => {
    const page = await details({ ...DEFAULT, discipline: 'slt', category: 'asd' });
    const { el } = page;
    expect([...el.querySelectorAll('dl.fields a.chip')].map((a) => a.getAttribute('href'))).toEqual(
      ['/catalog/disciplines/slt', '/catalog/medical-categories/asd'],
    );
    await openContent(page);
    const text = el.querySelector('app-session-form-content-tab')!.textContent!;
    expect(text).toContain('catalog.sessionForms.noQuestions');
    expect(text).toContain('catalog.sessionForms.noAttachments');
  });

  it('reads the forms of one discipline, category or diagnosis', async () => {
    const page = await list({ ...DEFAULT, discipline: 'slt' });
    for (const [type, key, id] of [
      ['catalog.discipline', 'discipline', 'slt'],
      ['catalog.medical_category', 'category', 'asd'],
      ['catalog.medical_diagnosis', 'diagnosis', 'rett'],
    ]) {
      await pick(page, type, id);
      expect((await page.flush()).get(key)).toBe(id);
    }
  });

  it('is open to a reader, who changes nothing', async () => {
    const { el } = await list(DEFAULT);
    expect(el.textContent).toContain('catalog.sessionForms.title');
    expect(el.querySelector('a[href="/catalog/session-forms/new"]')).toBeNull();
  });

  it.each(['new', 'f1/edit'])('does not open its form to a reader: %s', async (path) => {
    const { el } = await open(`/catalog/session-forms/${path}`, READER);
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('forbidden');
  });

  it('tells a change of the questions and attachments in words in the history', async () => {
    const page = await details(DEFAULT, [...READER, 'audit.view']);
    [...page.el.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!.click();
    await render(page);
    page.http
      .expectOne((r) => r.url === '/api/v1/audit')
      .flush({
        items: [
          {
            id: 'r1',
            timestamp: '2026-12-25T10:00:00Z',
            action: 'Update',
            entityName: 'ReferenceDefinition',
            entityId: 'f1',
            module: 'catalog',
            userId: 'u1',
            userEmail: 'layla@example.test',
            oldValues: { Attributes: JSON.stringify(DEFAULT) },
            newValues: {
              Attributes: JSON.stringify({
                questions: [slept, helped],
                requiredAttachments: [video],
              }),
            },
            changedColumns: ['Attributes'],
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
      });
    await render(page);
    const changes = [...page.el.querySelectorAll('app-audit-table .changes li')].map((c) =>
      [...c.querySelectorAll('strong, .muted > app-sentence')].map((part) =>
        part.textContent!.replace(/[\u2068\u2069]/g, ''),
      ),
    );
    const timing = 'catalog.values.questionTimings';
    expect(changes).toEqual([
      [
        'catalog.fields.questions',
        '—',
        `1. ${slept.text.ar} / ${slept.text.en} (${timing}.BeforeSession وcatalog.sessionForms.required) و` +
          `2. ${helped.text.ar} / ${helped.text.en} (${timing}.DuringOrAfterSession)`,
      ],
      ['catalog.fields.requiredAttachments', '—', 'catalog.values.fileKinds.Video'],
    ]);
  });
});
