import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SectionToReassign } from './data-access/section-models';
import { openDiagnosis } from './testing/open-diagnosis';
import { API, huda, mona, section, speech, student } from './testing/sections';

const LIST = `${API}/sections/to-reassign`;
const SUPERVISOR = {
  isHeadSupervisor: false,
  supervisorBranches: [{ id: 'b1', code: 'b1', nameAr: '', nameEn: '', isActive: true }],
};
const waiting: SectionToReassign = {
  sectionId: 'sec1',
  educationalDiagnosisId: 'e1',
  discipline: speech,
  student,
  formerAssignee: mona,
};

describe('the sections to reassign', () => {
  async function open(list: SectionToReassign[] = [waiting]) {
    const opened = await openDiagnosis('/diagnosis/sections/to-reassign', [], SUPERVISOR);
    opened.http.expectOne(LIST).flush(list);
    await opened.render();
    return opened;
  }

  it('are in the menu of a Supervisor, with who left and a link to each section', async () => {
    const { el } = await open();
    expect([...el.querySelectorAll('#module-nav a')].map((a) => a.getAttribute('href'))).toContain(
      '/diagnosis/sections/to-reassign',
    );
    const row = el.querySelector('tbody tr')!;
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/diagnosis/sections/sec1');
    expect(row.textContent).toContain('النطق');
    expect(row.textContent).toContain('طالب');
    expect(row.textContent).toContain('منى');
  });

  it('are given to someone else, and leave the list', async () => {
    const { http, el, button, render, requestTo } = await open();
    button('diagnosis.sections.toReassign.action')!.click();
    await render();
    http
      .expectOne(`${API}/sections/sec1`)
      .flush({ ...section, needsReassign: true, canAssign: true });
    (await requestTo(`${API}/educational-diagnoses/e1/assignees`)).flush([huda]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reassign-section-dialog')!;
    button('diagnosis.sections.give.one', dialog)!.click();
    const request = http.expectOne(`${API}/sections/sec1/assignee`);
    expect(request.request.body).toEqual({ assigneeId: 'u4' });
    request.flush({ ...section, assignee: huda.user, version: 5 });
    const again = await vi.waitFor(() => http.expectOne(LIST));
    again.flush([]);
    await render();
    expect(el.textContent).toContain('diagnosis.sections.toReassign.empty');
  });

  it('say why when one could not be given, and load again', async () => {
    const { http, el, button, render } = await open();
    button('diagnosis.sections.toReassign.action')!.click();
    await render();
    http
      .expectOne(`${API}/sections/sec1`)
      .flush({ code: 'diagnosis.sections.not_found' }, { status: 404, statusText: 'Not Found' });
    const again = await vi.waitFor(() => http.expectOne(LIST));
    again.flush([]);
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain(
      'diagnosis.errors.sections.not_found',
    );
  });

  it('can be tried again when they could not be loaded', async () => {
    const { http, el, render, button } = await openDiagnosis(
      '/diagnosis/sections/to-reassign',
      [],
      SUPERVISOR,
    );
    http.expectOne(LIST).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(el.textContent).not.toContain('diagnosis.sections.toReassign.empty');
    button('common.retry')!.click();
    await render();
    http.expectOne(LIST).flush([waiting]);
    await render();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('are not for anyone else', async () => {
    await openDiagnosis('/diagnosis/sections/to-reassign', [], {
      isHeadSupervisor: false,
      supervisorBranches: [],
    });
    expect(TestBed.inject(Router).url).toBe('/forbidden');
  });
});
