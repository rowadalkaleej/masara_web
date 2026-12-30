import { CareTeamPage, EducationalDiagnosis } from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';
import {
  API,
  ali,
  choose,
  diagnosis,
  huda,
  mona,
  motor,
  openSection,
  sara,
  section,
  speech,
  student,
  type,
} from './testing/sections';

const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
const TEAM = `${API}/students/s1/care-team`;

const team: CareTeamPage = {
  student,
  canAddAnyone: true,
  canAddMatching: true,
  canRemove: true,
  members: [],
  requiredSpecializations: [],
};
const required = { specialization: speech, isCovered: false };

async function open(answer: EducationalDiagnosis = diagnosis) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1');
  opened.http.expectOne(DIAGNOSIS).flush(answer);
  await opened.render();
  const card = () => opened.el.querySelector<HTMLElement>('app-sections-card')!;
  return {
    ...opened,
    card,
    rows: () => [...card().querySelectorAll<HTMLElement>('.section')],
    alert: () => opened.el.querySelector('[role=alert]')?.textContent ?? '',
  };
}

describe('the sections of an educational diagnosis', () => {
  it('show their discipline, who fills them, their state and how many items are answered', async () => {
    const { rows } = await open({
      ...diagnosis,
      canEdit: false,
      sections: [
        openSection,
        {
          ...openSection,
          id: 'sec2',
          discipline: motor,
          state: 'Signed',
          assignee: null,
          answered: 4,
          itemCount: 4,
          signedBy: sara,
          signedAt: '2026-03-09T08:00:00Z',
        },
      ],
    });
    const [first, second] = rows();
    expect(first.querySelector('a')!.getAttribute('href')).toBe('/diagnosis/sections/sec1');
    expect(first.querySelector('a')!.textContent).toContain('النطق');
    expect(first.textContent).toContain('diagnosis.sections.states.Open');
    expect(first.textContent).toContain('منى');
    expect(first.querySelector('.answered')!.textContent!.trim()).toBe('2 / 5');
    expect(first.textContent).not.toContain('diagnosis.sections.signedBy');

    expect(second.querySelector('a')!.getAttribute('href')).toBe('/diagnosis/sections/sec2');
    expect(second.textContent).toContain('diagnosis.sections.states.Signed');
    expect(second.textContent).toContain('diagnosis.sections.supervisors');
    expect(second.textContent).toContain('diagnosis.sections.signedBy');
    expect(second.textContent).toContain('سارة');
    expect(second.textContent).toContain('09/03/2026');
  });

  it('show why one was returned, and which one needs someone else', async () => {
    const { rows } = await open({
      ...diagnosis,
      sections: [
        { ...openSection, state: 'Returned', returnReason: 'Add the hearing level' },
        { ...openSection, id: 'sec2', needsReassign: true },
      ],
    });
    expect(rows()[0].textContent).toContain('diagnosis.sections.states.Returned');
    expect(rows()[0].textContent).toContain('Add the hearing level');
    expect(rows()[0].textContent).not.toContain('diagnosis.sections.needsReassign');
    expect(rows()[1].textContent).toContain('diagnosis.sections.needsReassign');
  });

  it('say when there is none, and offer a reader nothing to change', async () => {
    const { card } = await open({ ...diagnosis, canEdit: false, sections: [] });
    expect(card().textContent).toContain('diagnosis.sections.empty');
    expect(card().querySelectorAll('button')).toHaveLength(0);
  });
});

describe('picking a section', () => {
  const OPTIONS = `${DIAGNOSIS}/section-options`;
  const ASSIGNEES = `${DIAGNOSIS}/assignees`;
  const PICK = `${DIAGNOSIS}/sections`;

  async function openForm(answer: EducationalDiagnosis = diagnosis) {
    const opened = await open(answer);
    opened.button('diagnosis.sections.pick.action', opened.card())!.click();
    await opened.render();
    opened.http.expectOne(OPTIONS).flush([
      { discipline: speech, isSuggested: true },
      { discipline: motor, isSuggested: false },
    ]);
    (await opened.requestTo(ASSIGNEES)).flush([huda, ali]);
    await opened.render();
    const dialog = document.querySelector<HTMLElement>('app-pick-section-dialog')!;
    return {
      ...opened,
      dialog,
      pickDiscipline: (name: string) =>
        choose(dialog.querySelector('mat-select')!, name, opened.render),
    };
  }

  it('offers the suggested disciplines first and marked, with a link to the referral', async () => {
    const { dialog, render } = await openForm();
    expect(dialog.querySelector('a')!.getAttribute('href')).toBe('/diagnosis/referrals/r1');
    dialog.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await render();
    const options = [...document.querySelectorAll('mat-option')].map((o) => o.textContent!);
    expect(options).toHaveLength(2);
    expect(options[0]).toContain('النطق');
    expect(options[0]).toContain('diagnosis.sections.pick.suggested');
    expect(options[1]).toContain('الحركة');
    expect(options[1]).not.toContain('diagnosis.sections.pick.suggested');
  });

  it('has no link when there was no referral', async () => {
    const { dialog } = await openForm({ ...diagnosis, referralId: null });
    expect(dialog.querySelector('a')).toBeNull();
  });

  it('gives it to a staff member, matching first, and says they join the care team', async () => {
    const { http, dialog, button, render, rows, pickDiscipline } = await openForm();
    expect(dialog.textContent).toContain('diagnosis.sections.give.joins');
    expect(dialog.querySelector('.matching')!.textContent).toContain('هدى');
    expect(dialog.querySelector('.matching')!.textContent).toContain(
      'diagnosis.sections.give.member',
    );
    expect(dialog.querySelector('.others')!.textContent).toContain('علي');
    expect(dialog.querySelector('.others')!.textContent).not.toContain(
      'diagnosis.sections.give.member',
    );

    // A discipline has to be chosen first.
    button('diagnosis.sections.give.one', dialog.querySelector('.others')!)!.click();
    await render();
    http.expectNone(PICK);
    expect(dialog.textContent).toContain('validation.required');

    await pickDiscipline('الحركة');
    button('diagnosis.sections.give.one', dialog.querySelector('.others')!)!.click();
    const request = http.expectOne(PICK);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"7"');
    expect(request.request.body).toEqual({ disciplineId: 'c2', assigneeId: 'u5' });
    request.flush(
      {
        ...diagnosis,
        version: 8,
        sections: [openSection, { ...openSection, id: 'sec2', discipline: motor }],
      },
      { status: 201, statusText: 'Created' },
    );
    await vi.waitFor(async () => {
      await render();
      expect(rows()).toHaveLength(2);
    });
  });

  it('shows someone outside the required specializations as such, also when nobody matches', async () => {
    const { http, dialog, render, requestTo } = await openForm();
    (await requestTo(TEAM)).flush({ ...team, requiredSpecializations: [required] });
    type(dialog.querySelector<HTMLInputElement>('#section-staff-search')!, 'علي');
    (await requestTo(ASSIGNEES)).flush([ali]);
    await render();
    expect(dialog.querySelector('.matching')!.textContent).toContain(
      'diagnosis.careTeam.add.noMatching',
    );
    expect(dialog.querySelector('.others')!.textContent).toContain('علي');
    expect(dialog.querySelector('.others')!.textContent).toContain(
      'diagnosis.careTeam.add.othersHint',
    );
    http.expectNone(PICK);
  });

  it('shows nobody as outside while no specialization is required', async () => {
    const { dialog, render, requestTo } = await openForm();
    (await requestTo(TEAM)).flush(team);
    type(dialog.querySelector<HTMLInputElement>('#section-staff-search')!, 'علي');
    (await requestTo(ASSIGNEES)).flush([ali]);
    await render();
    expect(dialog.textContent).toContain('علي');
    expect(dialog.textContent).not.toContain('diagnosis.careTeam.add.othersHint');
  });

  it('keeps it for the Supervisors', async () => {
    const { http, dialog, button, pickDiscipline } = await openForm();
    await pickDiscipline('النطق');
    button('diagnosis.sections.give.keep', dialog)!.click();
    expect(http.expectOne(PICK).request.body).toEqual({ disciplineId: 'c1', assigneeId: null });
  });

  it.each([
    [400, 'diagnosis.sections.discipline_not_offered', 'sections.discipline_not_offered'],
    [409, 'diagnosis.sections.already_picked', 'sections.already_picked'],
    [409, 'diagnosis.educational_diagnoses.not_open', 'educational_diagnoses.not_open'],
    [409, 'common.concurrency_conflict', 'concurrency_conflict'],
  ])('closes, says why and loads the diagnosis again on %s %s', async (status, code, key) => {
    const { http, dialog, button, render, alert, pickDiscipline } = await openForm();
    await pickDiscipline('النطق');
    button('diagnosis.sections.give.keep', dialog)!.click();
    http.expectOne(PICK).flush({ code }, { status, statusText: 'Refused' });
    const again = await vi.waitFor(() => http.expectOne(DIAGNOSIS));
    again.flush({ ...diagnosis, version: 8 });
    await render();
    expect(alert()).toContain(key);
  });

  it('says when every offered discipline is picked', async () => {
    const { http, card, button, render } = await open();
    button('diagnosis.sections.pick.action', card())!.click();
    await render();
    http.expectOne(OPTIONS).flush([]);
    await render();
    expect(document.querySelector('app-pick-section-dialog')!.textContent).toContain(
      'diagnosis.sections.pick.none',
    );
  });
});

describe('reassigning a section', () => {
  const ASSIGNEES = `${DIAGNOSIS}/assignees`;
  const SECTION = `${API}/sections/sec1`;

  it('is offered to a Supervisor for an unsigned section only', async () => {
    const { rows, button } = await open({
      ...diagnosis,
      sections: [openSection, { ...openSection, id: 'sec2', state: 'Signed', signedBy: sara }],
    });
    expect(button('diagnosis.sections.give.reassign', rows()[0])).toBeTruthy();
    expect(button('diagnosis.sections.give.reassign', rows()[1])).toBeUndefined();
  });

  it('gives it to someone else, with the version of the section', async () => {
    const { http, rows, button, render, requestTo } = await open();
    button('diagnosis.sections.give.reassign', rows()[0])!.click();
    await render();
    http.expectOne(SECTION).flush({ ...section, canAssign: true });
    (await requestTo(ASSIGNEES)).flush([
      { user: mona, specializations: [speech], matches: true, isMember: true },
      huda,
    ]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reassign-section-dialog')!;
    expect(dialog.textContent).toContain('diagnosis.sections.give.joins');
    // It is Mona's already.
    expect([...dialog.querySelectorAll('.name')].map((n) => n.textContent!.trim())).toEqual([
      'هدى',
    ]);

    button('diagnosis.sections.give.one', dialog)!.click();
    const request = http.expectOne(`${SECTION}/assignee`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ assigneeId: 'u4' });
    request.flush({ ...section, assignee: huda.user, version: 5 });
    const again = await vi.waitFor(() => http.expectOne(DIAGNOSIS));
    again.flush({ ...diagnosis, sections: [{ ...openSection, assignee: huda.user }] });
    await render();
    expect(rows()[0].textContent).toContain('هدى');
  });

  it('shows someone outside the required specializations as such, also when nobody matches', async () => {
    const { http, rows, button, render, requestTo } = await open();
    button('diagnosis.sections.give.reassign', rows()[0])!.click();
    await render();
    http.expectOne(SECTION).flush({ ...section, canAssign: true });
    (await requestTo(TEAM)).flush({ ...team, requiredSpecializations: [required] });
    (await requestTo(ASSIGNEES)).flush([ali]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reassign-section-dialog')!;
    expect(dialog.querySelector('.others')!.textContent).toContain('علي');
    expect(dialog.querySelector('.others')!.textContent).toContain(
      'diagnosis.careTeam.add.othersHint',
    );
  });

  it('says why when the section was signed meanwhile', async () => {
    const { http, rows, button, render, requestTo, alert } = await open();
    button('diagnosis.sections.give.reassign', rows()[0])!.click();
    await render();
    http.expectOne(SECTION).flush(section);
    (await requestTo(ASSIGNEES)).flush([huda]);
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reassign-section-dialog')!;
    button('diagnosis.sections.give.keep', dialog)!.click();
    const request = http.expectOne(`${SECTION}/assignee`);
    expect(request.request.body).toEqual({ assigneeId: null });
    request.flush({ code: 'diagnosis.sections.signed' }, { status: 409, statusText: 'Conflict' });
    const again = await vi.waitFor(() => http.expectOne(DIAGNOSIS));
    again.flush({ ...diagnosis, sections: [{ ...openSection, state: 'Signed' }] });
    await render();
    expect(alert()).toContain('diagnosis.errors.sections.signed');
    expect(button('diagnosis.sections.give.reassign')).toBeUndefined();
  });
});

describe('the state of an educational diagnosis', () => {
  const cancelled: EducationalDiagnosis = {
    ...diagnosis,
    state: 'Cancelled',
    canEdit: false,
    cancelledBy: sara,
    cancelledAt: '2026-03-10T08:00:00Z',
    cancelReason: 'Moved to another school',
    sections: [{ ...openSection, canFill: false }],
  };

  it('shows clearly that it is Submitted, and can still be cancelled', async () => {
    const { el, button } = await open({
      ...diagnosis,
      state: 'Submitted',
      submittedAt: '2026-03-09T08:00:00Z',
    });
    expect(el.querySelector('.state-note')!.textContent).toContain(
      'diagnosis.educational.submittedNote',
    );
    expect(el.textContent).toContain('diagnosis.educational.states.Submitted');
    expect(el.textContent).toContain('09/03/2026');
    expect(button('diagnosis.educational.cancel.action')).toBeTruthy();
  });

  it('shows who cancelled it and why, and leaves no form or button', async () => {
    const { el } = await open(cancelled);
    expect(el.querySelector('.state-note')!.textContent).toContain(
      'diagnosis.educational.cancelledNote',
    );
    expect(el.textContent).toContain('diagnosis.educational.states.Cancelled');
    expect(el.textContent).toContain('Moved to another school');
    expect(el.textContent).toContain('سارة');
    expect(el.textContent).toContain('10/03/2026');
    expect(el.querySelectorAll('.content form')).toHaveLength(0);
    expect(el.querySelectorAll('.content button')).toHaveLength(0);
  });

  it('is cancelled after a confirmation, with an optional reason', async () => {
    const { http, el, button, render } = await open();
    const cancel = button('diagnosis.educational.cancel.action')!;
    cancel.focus();
    cancel.click();
    await render();
    const dialog = document.querySelector<HTMLElement>('app-reason-dialog')!;
    http.expectNone(`${DIAGNOSIS}/cancel`);
    type(dialog.querySelector('textarea')!, ' Moved ');
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const request = http.expectOne(`${DIAGNOSIS}/cancel`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"7"');
    expect(request.request.body).toEqual({ reason: 'Moved' });
    request.flush(cancelled);
    await vi.waitFor(async () => {
      await render();
      expect(el.textContent).toContain('diagnosis.educational.states.Cancelled');
    });
    expect(el.querySelectorAll('.content button')).toHaveLength(0);
    // The button that had the focus is gone, and the title bar has no other.
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
  });

  it('can be cancelled without a reason', async () => {
    const { http, button, render } = await open();
    button('diagnosis.educational.cancel.action')!.click();
    await render();
    document.querySelector<HTMLButtonElement>('app-reason-dialog button[type=submit]')!.click();
    expect(http.expectOne(`${DIAGNOSIS}/cancel`).request.body).toEqual({ reason: null });
  });

  it('is not offered to a reader to cancel', async () => {
    const { button } = await open({ ...diagnosis, canEdit: false });
    expect(button('diagnosis.educational.cancel.action')).toBeUndefined();
  });
});
