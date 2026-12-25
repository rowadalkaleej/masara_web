import { EducationalDiagnosis } from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import { API, diagnosis, type } from './testing/sections';

const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
const LINE = `${DIAGNOSIS}/weak-point-line`;
const T = 'diagnosis.weakPointLine';

async function open(answer: EducationalDiagnosis = diagnosis) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
  opened.http.expectOne(DIAGNOSIS).flush(answer);
  await opened.render();
  const card = () => opened.el.querySelector<HTMLElement>('app-weak-point-line-card')!;
  const field = () => card().querySelector<HTMLInputElement>('input')!;
  return {
    ...opened,
    card,
    field,
    inForce: () => card().querySelector('.line')!.textContent!.trim(),
    save: async (line: string) => {
      type(field(), line);
      card().querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await opened.render();
    },
  };
}

describe('the weak-point line of an educational diagnosis', () => {
  it("is the school's line until it is changed, and a reader sees which one is in force", async () => {
    const { card, inForce } = await open({ ...diagnosis, canEdit: false });
    expect(inForce()).toBe('7');
    expect(card().textContent).toContain(`${T}.ofSchool`);
    expect(card().textContent).not.toContain(`${T}.changed`);
    expect(card().querySelectorAll('input, button')).toHaveLength(0);
  });

  it('says to a reader that it was changed for this diagnosis', async () => {
    const { card, inForce } = await open({
      ...diagnosis,
      canEdit: false,
      weakPointLine: 5,
      isLineOverridden: true,
    });
    expect(inForce()).toBe('5');
    expect(card().textContent).toContain(`${T}.changed`);
    expect(card().textContent).not.toContain(`${T}.ofSchool`);
    expect(card().querySelectorAll('input, button')).toHaveLength(0);
  });

  it('is changed by a Supervisor, and the next change goes with the new version', async () => {
    const { http, card, field, inForce, button, render, save } = await open();
    expect(field().value).toBe('7');
    expect(button(`${T}.useSchool`, card())).toBeUndefined();
    await save('5');
    const request = http.expectOne(LINE);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"7"');
    expect(request.request.body).toEqual({ line: 5 });
    request.flush({ ...diagnosis, weakPointLine: 5, isLineOverridden: true, version: 8 });
    await render();
    expect(inForce()).toBe('5');
    expect(card().textContent).toContain(`${T}.changed`);

    button(`${T}.useSchool`, card())!.click();
    const back = http.expectOne(LINE);
    expect(back.request.headers.get('If-Match')).toBe('"8"');
    expect(back.request.body).toEqual({ line: null });
    back.flush({ ...diagnosis, version: 9 });
    await render();
    expect(inForce()).toBe('7');
    expect(field().value).toBe('7');
    expect(card().textContent).toContain(`${T}.ofSchool`);
  });

  it('can be 0', async () => {
    const { http, save } = await open();
    await save('0');
    expect(http.expectOne(LINE).request.body).toEqual({ line: 0 });
  });

  it.each([
    ['', 'validation.required'],
    ['-1', 'validation.out_of_range'],
    ['11', 'validation.out_of_range'],
    ['6.5', 'validation.integer'],
  ])('is not saved as "%s"', async (line, message) => {
    const { http, card, save } = await open();
    await save(line);
    http.expectNone(LINE);
    expect(card().textContent).toContain(message);
  });

  it('is not taken for a change when the same number is saved', async () => {
    const { http, save } = await open();
    await save('7');
    http.expectNone(LINE);
  });

  it('shows the latest and says why when someone else changed the diagnosis first', async () => {
    const { http, el, field, inForce, render, save } = await open();
    await save('5');
    http
      .expectOne(LINE)
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    http
      .expectOne(DIAGNOSIS)
      .flush({ ...diagnosis, weakPointLine: 4, isLineOverridden: true, version: 9 });
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('concurrency_conflict');
    expect(inForce()).toBe('4');
    // What was typed waits for the next try.
    expect(field().value).toBe('5');
    await save('5');
    expect(http.expectOne(LINE).request.headers.get('If-Match')).toBe('"9"');
  });

  it('says what the API refused', async () => {
    const { http, card, render, save } = await open();
    await save('5');
    http
      .expectOne(LINE)
      .flush(
        { code: 'diagnosis.educational_diagnoses.line_out_of_range' },
        { status: 400, statusText: 'Bad Request' },
      );
    await render();
    expect(card().querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.educational_diagnoses.line_out_of_range',
    );
  });
});
