import { EducationalDiagnosis, NewlyLinked } from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import {
  API,
  diagnosis,
  huda,
  language,
  motor,
  openSection,
  section,
  speech,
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
    expect(button(`${T}.addItems`, card())!.disabled).toBe(true);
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
    expect(button(`${T}.addItems`, card())!.disabled).toBe(false);
  });
});
