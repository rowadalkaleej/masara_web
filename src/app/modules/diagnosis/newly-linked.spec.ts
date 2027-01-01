import { canBePressed, expectFocusNotNowOn, expectFocusOn } from '@shared/testing';
import {
  EducationalDiagnosis,
  EducationalDiagnosisSummary,
  MedicalDiagnosisItem,
  NewlyLinked,
  StudentDiagnosisPage,
} from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import {
  API,
  diagnosis,
  huda,
  language,
  motor,
  openSection,
  sara,
  section,
  speech,
  student,
  voice,
} from './testing/sections';

const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
const T = 'diagnosis.newlyLinked';

const hums = {
  skillItemId: 'k8',
  nameAr: 'يهمهم',
  nameEn: 'Hums',
  type: 'Rating' as const,
  skillArea: voice,
};
const answers = {
  ...hums,
  skillItemId: 'k9',
  nameAr: 'يجيب',
  nameEn: 'Answers',
  skillArea: language,
};
const linked: NewlyLinked = {
  medicalDiagnoses: [
    {
      id: 'm2',
      diagnosis: { id: 'd2', code: 'HEAR', nameAr: 'ضعف السمع', nameEn: 'Hearing loss' },
      enteredAt: '2026-03-20T08:00:00Z',
    },
  ],
  disciplines: [motor],
  sections: [{ sectionId: 'sec1', discipline: speech, state: 'Open', items: [hums, answers] }],
};

const hearing: MedicalDiagnosisItem = {
  id: 'm2',
  diagnosis: { id: 'd2', code: 'HEAR', nameAr: 'ضعف السمع', nameEn: 'Hearing loss' },
  category: { id: 'c2', code: 'SENS', nameAr: 'حسي', nameEn: 'Sensory' },
  subtype: null,
  severity: null,
  reportCode: null,
  diagnosedOn: null,
  bodyType: null,
  bodyName: null,
  professionalName: null,
  reportNumber: null,
  reportDate: null,
  recommendations: null,
  notes: null,
  state: 'Current',
  enteredBy: sara,
  enteredAt: '2026-03-20T08:00:00Z',
  noLongerAppliesBy: null,
  noLongerAppliesAt: null,
  version: 1,
  report: 'Missing',
  reportExpectedOn: null,
  files: [],
  isHiddenFromGuardian: false,
};
/** As a Supervisor reads it. */
const studentPage: StudentDiagnosisPage = {
  student,
  canEdit: true,
  canAdd: true,
  canOpenFiles: true,
  canAcceptUploads: false,
  canHide: false,
  facts: {
    noorCategory: null,
    disabilityCardNumber: null,
    disabilityCardExpiry: null,
    updatedBy: null,
    updatedAt: null,
    version: null,
  },
  current: null,
  reDiagnosis: null,
  medicalDiagnoses: [hearing],
};

async function open(newlyLinked: NewlyLinked | null = linked, rest = {}) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
  const { http, el, render } = opened;
  http.expectOne(DIAGNOSIS).flush({ ...diagnosis, ...rest, newlyLinked });
  await render();
  const card = () => el.querySelector<HTMLElement>('app-newly-linked-card')!;
  return {
    ...opened,
    card,
    boxes: () => [...card().querySelectorAll<HTMLInputElement>('input[type=checkbox]')],
    alert: () => el.querySelector('[role=alert]')?.textContent ?? '',
    /** The next request that reads the diagnosis again. */
    readAgain: async (latest: Partial<EducationalDiagnosis>) => {
      const again = await vi.waitFor(() => http.expectOne(DIAGNOSIS));
      again.flush({ ...diagnosis, version: 8, ...latest });
      await render();
    },
  };
}

describe('what a later medical diagnosis links to', () => {
  it('shows with the medical diagnosis it comes from, and adds nothing by itself', async () => {
    const { http, card, boxes } = await open();
    expect(card().textContent).toContain('ضعف السمع');
    expect(card().textContent).toContain('20/03/2026');
    expect(card().textContent).toContain('الحركة');
    expect(card().textContent).toContain('يهمهم');
    expect(boxes().map((b) => b.checked)).toEqual([false, false]);
    http.expectNone((r) => r.method !== 'GET');
  });

  it('is not there when there is nothing new', async () => {
    const { card } = await open(null);
    expect(card()).toBeNull();
  });

  it('lets a Supervisor pick the section of a linked discipline, chosen already', async () => {
    const { http, card, button, render, requestTo } = await open();
    button(`${T}.addSection`, card())!.click();
    await render();
    http.expectOne(`${DIAGNOSIS}/section-options`).flush([
      { discipline: { ...motor, id: 'c3', nameAr: 'النفس' }, isSuggested: false },
      { discipline: motor, isSuggested: true },
    ]);
    (await requestTo(`${DIAGNOSIS}/assignees`)).flush([huda]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-pick-section-dialog')!;
    expect(dialog.querySelector('mat-select')!.textContent).toContain('الحركة');
    button('diagnosis.sections.give.one', dialog)!.click();
    const request = http.expectOne(`${DIAGNOSIS}/sections`);
    expect(request.request.headers.get('If-Match')).toBe('"7"');
    expect(request.request.body).toEqual({ disciplineId: 'c2', assigneeId: 'u4' });
    request.flush(
      { ...diagnosis, version: 8, newlyLinked: { ...linked, disciplines: [] } },
      { status: 201, statusText: 'Created' },
    );
    await vi.waitFor(async () => {
      await render();
      expect(card().textContent).not.toContain('الحركة');
    });
  });

  it('adds the chosen items to an unsigned section, with the version it has now', async () => {
    const { http, card, boxes, button, render, readAgain } = await open();
    button(`${T}.addItems`, card())!.focus();
    expectFocusNotNowOn(`${T}.addItems`, 'diagnosis.chooseOne');
    boxes()[1].click();
    await render();
    button(`${T}.addItems`, card())!.click();
    http.expectOne(`${API}/sections/sec1`).flush(section);
    const request = http.expectOne(`${API}/sections/sec1/items`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ skillItemIds: ['k9'] });
    request.flush({ ...section, version: 5 });
    await readAgain({
      newlyLinked: {
        ...linked,
        disciplines: [],
        sections: [{ ...linked.sections[0], items: [hums] }],
      },
    });
    expect(card().textContent).not.toContain('يجيب');
    expect(boxes().map((b) => b.checked)).toEqual([false]);
    expectFocusNotNowOn(`${T}.addItems`, 'diagnosis.chooseOne');
  });

  it.each([
    ['of the card once its section is done', { ...linked, sections: [] }, `${T}.title`],
    ['of the page once all is done', null, 'diagnosis.educational.title'],
  ])('gives the focus to the title %s', async (_, left, title) => {
    const { http, card, boxes, button, render, readAgain } = await open();
    boxes().forEach((box) => box.click());
    await render();
    button(`${T}.addItems`, card())!.focus();
    button(`${T}.addItems`, card())!.click();
    http.expectOne(`${API}/sections/sec1`).flush(section);
    http.expectOne(`${API}/sections/sec1/items`).flush({ ...section, version: 5 });
    await readAgain({ newlyLinked: left });
    expect(expectFocusOn(title).tagName).toMatch(/^H[12]$/);
  });

  it('says to choose at least one item for as long as none is chosen', async () => {
    const { card, boxes, render } = await open();
    expect(card().textContent).toContain('diagnosis.chooseOne');
    boxes()[0].click();
    await render();
    expect(card().textContent).not.toContain('diagnosis.chooseOne');
  });

  it('says that a signed section has to be returned first, and links to it', async () => {
    const { card, boxes, button } = await open({
      ...linked,
      disciplines: [],
      sections: [{ ...linked.sections[0], state: 'Signed' }],
    });
    expect(card().textContent).toContain(`${T}.returnFirst`);
    expect(card().textContent).toContain('يهمهم');
    expect(card().querySelector('a')!.getAttribute('href')).toBe('/diagnosis/sections/sec1');
    expect(boxes()).toHaveLength(0);
    expect(button(`${T}.addItems`)).toBeUndefined();
  });

  it('says why when the section was signed meanwhile, and shows that it has to be returned', async () => {
    const { http, card, boxes, button, render, alert, readAgain } = await open();
    boxes()[0].click();
    await render();
    button(`${T}.addItems`, card())!.click();
    http.expectOne(`${API}/sections/sec1`).flush({ ...section, state: 'Signed' });
    http
      .expectOne(`${API}/sections/sec1/items`)
      .flush({ code: 'diagnosis.sections.signed' }, { status: 409, statusText: 'Conflict' });
    await readAgain({
      sections: [{ ...openSection, state: 'Signed' }],
      newlyLinked: { ...linked, sections: [{ ...linked.sections[0], state: 'Signed' }] },
    });
    expect(alert()).toContain('diagnosis.errors.sections.signed');
    expect(card().textContent).toContain(`${T}.returnFirst`);
  });

  it('keeps what was chosen when the connection fails', async () => {
    const { http, card, boxes, button, render } = await open();
    boxes()[0].click();
    await render();
    button(`${T}.addItems`, card())!.click();
    http.expectOne(`${API}/sections/sec1`).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(boxes().map((b) => b.checked)).toEqual([true, false]);
    expect(canBePressed(button(`${T}.addItems`, card())!)).toBe(true);
  });
});

describe("on the student's diagnosis page, what a later medical diagnosis links to", () => {
  const LINK = 'a[href="/diagnosis/educational-diagnoses/e1"]';
  const started: EducationalDiagnosisSummary = {
    id: 'e1',
    purpose: 'FirstDiagnosis',
    state: 'InProgress',
    startedAt: '2026-03-05T08:00:00Z',
    startedBy: sara,
  };

  /** Opens the page of a student with one medical diagnosis, added after the educational one started. */
  async function openStudent(
    rest: Partial<StudentDiagnosisPage> = {},
    diagnoses: EducationalDiagnosisSummary[] = [started],
  ) {
    const opened = await openDiagnosis('/diagnosis/students/s1');
    const { http, el, render } = opened;
    http.expectOne(`${API}/students/s1/medical-diagnoses`).flush({ ...studentPage, ...rest });
    await render();
    http.expectOne(`${API}/students/s1/educational-diagnoses`).flush(diagnoses);
    await render();
    return { ...opened, note: () => el.querySelector<HTMLElement>('app-newly-linked-note')! };
  }

  it('is said to a Supervisor in one line, with a link to the open educational diagnosis', async () => {
    const { http, note, render } = await openStudent();
    http.expectOne(DIAGNOSIS).flush({ ...diagnosis, newlyLinked: linked });
    await render();
    expect(note().textContent).toContain(`${T}.note`);
    expect(note().querySelector(LINK)).toBeTruthy();
  });

  it('is also said of one that was added while the diagnosis before the re-diagnosis was open', async () => {
    const { http, note, render } = await openStudent({}, [
      { ...started, purpose: 'ReDiagnosis', startedAt: '2026-03-25T08:00:00Z' },
      { ...started, id: 'e0', state: 'Approved' },
    ]);
    http.expectOne(DIAGNOSIS).flush({ ...diagnosis, newlyLinked: linked });
    await render();
    expect(note().textContent).toContain(`${T}.note`);
  });

  it('is not mentioned when there is nothing to choose', async () => {
    const { http, note, render } = await openStudent();
    http.expectOne(DIAGNOSIS).flush({ ...diagnosis, newlyLinked: null });
    await render();
    expect(note().textContent!.trim()).toBe('');
  });

  it.each<[string, Partial<StudentDiagnosisPage>, EducationalDiagnosisSummary[]]>([
    ['the reader is not a Supervisor', { canEdit: false }, [started]],
    ['no educational diagnosis is open', {}, [{ ...started, state: 'Approved' }]],
    [
      'the medical diagnosis was there before it started',
      { medicalDiagnoses: [{ ...hearing, enteredAt: '2026-03-01T08:00:00Z' }] },
      [started],
    ],
    [
      'the medical diagnosis no longer applies',
      { medicalDiagnoses: [{ ...hearing, state: 'NoLongerApplies' }] },
      [started],
    ],
  ])('is not asked for when %s', async (_, rest, diagnoses) => {
    const { http, el } = await openStudent(rest, diagnoses);
    http.expectNone(DIAGNOSIS);
    expect(el.textContent).not.toContain(`${T}.note`);
  });
});
