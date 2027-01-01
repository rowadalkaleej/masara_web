import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogState } from '@angular/material/dialog';
import { canBePressed, expectFocusOn, expectFocusWaitsOn, tryToClose } from '@shared/testing';
import {
  CareTeamCandidate,
  CareTeamPage,
  MedicalDiagnosisItem,
  StudentDiagnosisPage,
} from './data-access/models';
import { openDiagnosis } from './testing/open-diagnosis';

const API = '/api/v1/diagnosis';
const PAGE = `${API}/students/s1/medical-diagnoses`;
const TEAM = `${API}/students/s1/care-team`;

const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
/** The page of a Supervisor. */
const page: StudentDiagnosisPage = {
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
  medicalDiagnoses: [],
};
const speech = { id: 'p1', code: 'SPEECH', nameAr: 'نطق', nameEn: 'Speech' };
const autism = { id: 'p2', code: 'AUTISM', nameAr: 'توحد', nameEn: 'Autism' };
const maths = { id: 'p3', code: 'MATHS', nameAr: 'رياضيات', nameEn: 'Maths' };
const mona = { id: 'u2', fullName: 'منى', fullNameEn: 'Mona' };
const omar = { id: 'u3', fullName: 'عمر', fullNameEn: 'Omar' };
const team: CareTeamPage = {
  student,
  canAddAnyone: true,
  canAddMatching: true,
  canRemove: true,
  members: [
    {
      user: mona,
      specializations: [speech],
      isOutsideSpecialization: false,
      addedBy: sara,
      addedAt: '2026-02-01T08:00:00Z',
    },
    {
      user: omar,
      specializations: [maths],
      isOutsideSpecialization: true,
      addedBy: sara,
      addedAt: '2026-02-03T08:00:00Z',
    },
  ],
  requiredSpecializations: [
    { specialization: speech, isCovered: true },
    { specialization: autism, isCovered: false },
  ],
};
const medical: MedicalDiagnosisItem = {
  id: 'm1',
  diagnosis: { id: 'd1', code: 'ASD', nameAr: 'اضطراب', nameEn: 'Disorder' },
  category: { id: 'c1', code: 'NEURO', nameAr: 'نمائي', nameEn: 'Neurodevelopmental' },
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
  enteredAt: '2026-02-01T08:00:00Z',
  noLongerAppliesBy: null,
  noLongerAppliesAt: null,
  version: 3,
  report: 'Missing',
  reportExpectedOn: null,
  files: [],
  isHiddenFromGuardian: false,
};
const READER = { canAddAnyone: false, canAddMatching: false, canRemove: false };

describe('the care team of a student', () => {
  async function open(answer: CareTeamPage = team, of: StudentDiagnosisPage = page) {
    const opened = await openDiagnosis('/diagnosis/students/s1');
    const { http, el, render } = opened;
    http.expectOne(PAGE).flush(of);
    await render();
    http.expectOne(TEAM).flush(answer);
    await render();
    const card = () => el.querySelector<HTMLElement>('app-care-team-card')!;
    return {
      ...opened,
      card,
      members: () => [...card().querySelectorAll<HTMLElement>('.member')],
      required: () => [...card().querySelectorAll<HTMLElement>('.required li')],
    };
  }

  it('shows the members with their specializations, and who is outside specialization', async () => {
    const { members } = await open();
    expect(members().map((m) => m.querySelector('.name')!.textContent!.trim())).toEqual([
      'منى',
      'عمر',
    ]);
    expect(members()[0].textContent).toContain('نطق');
    expect(members()[0].textContent).not.toContain('diagnosis.careTeam.outside');
    expect(members()[1].textContent).toContain('رياضيات');
    expect(members()[1].textContent).toContain('diagnosis.careTeam.outside');
    expect(members()[1].textContent).toContain('سارة');
    expect(members()[1].textContent).toContain('03/02/2026');
  });

  it('shows each required specialization as covered or not, an uncovered one as a warning only', async () => {
    const { card, required, button } = await open();
    expect(required().map((r) => r.textContent!.trim().split(/\s+/))).toEqual([
      ['نطق', 'diagnosis.careTeam.covered'],
      ['توحد', 'diagnosis.careTeam.notCovered'],
    ]);
    expect(card().querySelector('.alert-warning')!.textContent).toContain(
      'diagnosis.careTeam.uncoveredHint',
    );
    expect(card().querySelector('[role=alert]')).toBeNull();
    expect(canBePressed(button('diagnosis.careTeam.add.action', card())!)).toBe(true);
    expect(canBePressed(button('diagnosis.medical.add')!)).toBe(true);
  });

  it('gives no warning when every required specialization is covered', async () => {
    const { card } = await open({
      ...team,
      requiredSpecializations: [{ specialization: speech, isCovered: true }],
    });
    expect(card().querySelector('.alert-warning')).toBeNull();
  });

  it('says when nobody is on the team, and when nothing is required', async () => {
    const { card } = await open({ ...team, members: [], requiredSpecializations: [] });
    expect(card().textContent).toContain('diagnosis.careTeam.empty');
    expect(card().textContent).toContain('diagnosis.careTeam.noneRequired');
  });

  it('is read only for someone who may not change it', async () => {
    const { card, members } = await open({ ...team, ...READER });
    expect(members()).toHaveLength(2);
    expect(card().querySelectorAll('button')).toHaveLength(0);
  });

  it('can be tried again when it could not be loaded', async () => {
    const { http, el, render, button } = await openDiagnosis('/diagnosis/students/s1');
    http.expectOne(PAGE).flush(page);
    await render();
    http.expectOne(TEAM).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    const card = el.querySelector<HTMLElement>('app-care-team-card')!;
    button('common.retry', card)!.click();
    await render();
    http.expectOne(TEAM).flush(team);
    await render();
    expect(card.querySelectorAll('.member')).toHaveLength(2);
  });

  it('is read again when the medical diagnoses change, because they decide what is required', async () => {
    const { http, el, render, button, required } = await open(team, {
      ...page,
      medicalDiagnoses: [medical],
    });
    button('noLongerApplies.action', el.querySelector('app-medical-diagnosis-record')!)!.click();
    await render();
    http
      .expectOne(`${API}/medical-diagnoses/m1/no-longer-applies`)
      .flush({ ...medical, state: 'NoLongerApplies', noLongerAppliesBy: sara });
    await render();
    http.expectOne(TEAM).flush({ ...team, requiredSpecializations: [] });
    await render();
    expect(required().map((r) => r.textContent!.trim())).toEqual([
      'diagnosis.careTeam.noneRequired',
    ]);
  });

  it.each([
    ['a Supervisor', { canEdit: true, canAdd: true }, true],
    ['a specialist on the care team', { canEdit: false, canAdd: true }, true],
    ['a teacher on the care team', { canEdit: false, canAdd: false }, false],
  ])('offers to add a medical diagnosis as the API says: %s', async (_who, may, offered) => {
    const { el, button } = await open(
      { ...team, ...READER },
      { ...page, ...may, medicalDiagnoses: [medical] },
    );
    expect(!!button('diagnosis.medical.add')).toBe(offered);
    // Marking one "no longer applies" and the student-level facts stay with Supervisors.
    expect(!!button('noLongerApplies.action')).toBe(may.canEdit);
    expect(!!button('definitions.actions.edit', el.querySelector('app-student-facts-card')!)).toBe(
      may.canEdit,
    );
  });

  describe('removing a member', () => {
    const REMOVE = `${TEAM}/u3/remove`;

    it('asks first, then the member is off the team', async () => {
      const { http, render, button, members, confirms, asked } = await open();
      confirms.answer = false;
      button('common.remove', members()[1])!.click();
      await render();
      http.expectNone(REMOVE);

      confirms.answer = true;
      button('common.remove', members()[1])!.click();
      await render();
      expect(asked[1]).toMatchObject({
        messageKey: 'diagnosis.careTeam.remove.message',
        params: { name: 'عمر' },
        danger: true,
      });
      const request = http.expectOne(REMOVE);
      expect(request.request.method).toBe('POST');
      request.flush({ ...team, members: [team.members[0]] });
      await render();
      expect(members()).toHaveLength(1);
      expect(members()[0].textContent).toContain('منى');
    });

    it.each([
      ['the next member', team, 'common.remove'],
      ['"Add" after the last one', { ...team, members: [team.members[0]] }, 'careTeam.add.action'],
      [
        'the title when nobody can be added',
        { ...team, members: [team.members[0]], canAddAnyone: false, canAddMatching: false },
        'diagnosis.careTeam.title',
      ],
    ])('gives the focus to %s', async (_, answer, name) => {
      const { http, render, button, members, card } = await open(answer);
      const remove = button('common.remove', members()[0])!;
      remove.focus();
      remove.click();
      await render();
      expectFocusWaitsOn('common.remove');
      http
        .expectOne(`${TEAM}/u2/remove`)
        .flush({ ...answer, members: answer.members.filter(({ user }) => user !== mona) });
      await render();
      expect(card().contains(document.activeElement)).toBe(true);
      expectFocusOn(name);
    });

    it('is not offered to someone who may only add', async () => {
      const { members } = await open({ ...team, canAddAnyone: false, canRemove: false });
      expect(members().flatMap((m) => [...m.querySelectorAll('button')])).toEqual([]);
    });

    it.each([
      [404, 'diagnosis.care_team.not_member', 'diagnosis.errors.care_team.not_member'],
      [403, 'diagnosis.care_team.not_allowed', 'diagnosis.errors.care_team.not_allowed'],
      [404, 'diagnosis.students.not_found', 'diagnosis.errors.students.not_found'],
    ])(
      'says why and loads the page again when the API answers %s %s',
      async (status, code, key) => {
        const { http, el, render, button, members } = await open();
        button('common.remove', members()[1])!.click();
        await render();
        http.expectOne(REMOVE).flush({ code }, { status, statusText: 'Refused' });
        await render();
        http.expectOne(PAGE).flush(structuredClone(page));
        await render();
        http.expectOne(TEAM).flush({ ...team, members: [team.members[0]] });
        await render();
        expect(el.querySelector('[role=alert]')!.textContent).toContain(key);
        expect(members()).toHaveLength(1);
      },
    );

    it('says on the card why the API refused, until it is tried again', async () => {
      const { http, render, button, members, card } = await open();
      const alert = () => card().querySelector('[role=alert]');
      button('common.remove', members()[1])!.click();
      await render();
      http
        .expectOne(REMOVE)
        .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
      await render();
      expect(alert()!.textContent).toContain('definitions.errors.concurrency_conflict');
      expect(members()).toHaveLength(2);
      button('common.remove', members()[1])!.click();
      await render();
      expect(alert()).toBeNull();
    });

    it('can be tried again when the API could not be reached', async () => {
      const { http, render, button, members } = await open();
      button('common.remove', members()[1])!.click();
      await render();
      http.expectOne(REMOVE).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      http.expectNone(PAGE);
      button('common.remove', members()[1])!.click();
      await render();
      http.expectOne(REMOVE);
    });
  });

  describe('adding a member', () => {
    const CANDIDATES = `${TEAM}/candidates`;
    const huda: CareTeamCandidate = {
      user: { id: 'u4', fullName: 'هدى', fullNameEn: 'Huda' },
      specializations: [autism, speech],
      matches: true,
    };
    const ali: CareTeamCandidate = {
      user: { id: 'u5', fullName: 'علي', fullNameEn: 'Ali' },
      specializations: [],
      matches: false,
    };

    async function openForm(answer: CareTeamPage = team, candidates = [huda, ali]) {
      const opened = await open(answer);
      opened.button('diagnosis.careTeam.add.action', opened.card())!.click();
      await opened.render();
      const request = await opened.requestTo(CANDIDATES);
      expect(request.request.params.keys()).toEqual([]);
      request.flush(candidates);
      await opened.render();
      const dialog = document.querySelector<HTMLElement>('app-add-care-team-member-dialog')!;
      return {
        ...opened,
        dialog,
        names: (group: string) =>
          [...dialog.querySelectorAll(`.${group} .name`)].map((n) => n.textContent!.trim()),
        search: (text: string) => {
          const input = dialog.querySelector('input')!;
          input.value = text;
          input.dispatchEvent(new Event('input'));
        },
      };
    }

    it('offers a Supervisor the matching staff first, apart from the others', async () => {
      const { dialog, names } = await openForm();
      expect(names('matching')).toEqual(['هدى']);
      expect(names('others')).toEqual(['علي']);
      expect(dialog.querySelector('.matching')!.textContent).toContain('توحد');
      expect(dialog.querySelector('.others')!.textContent).toContain(
        'diagnosis.careTeam.add.othersHint',
      );
      expect(
        dialog
          .querySelector('.matching')!
          .compareDocumentPosition(dialog.querySelector('.others')!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('lets a Supervisor add someone outside specialization, also when a matching one exists', async () => {
      const { http, dialog, button, members, render } = await openForm();
      button('diagnosis.careTeam.add.one', dialog.querySelector('.others')!)!.click();
      const request = http.expectOne(TEAM);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ userId: 'u5' });
      request.flush(
        {
          ...team,
          members: [
            ...team.members,
            {
              ...ali,
              isOutsideSpecialization: true,
              addedBy: sara,
              addedAt: '2026-02-04T08:00:00Z',
            },
          ],
        },
        { status: 201, statusText: 'Created' },
      );
      await vi.waitFor(async () => {
        await render();
        expect(members()).toHaveLength(3);
      });
      expect(members()[2].textContent).toContain('علي');
      expect(members()[2].textContent).toContain('diagnosis.careTeam.outside');
    });

    it('offers a Branch Manager matching staff only', async () => {
      const { dialog, names } = await openForm({ ...team, ...READER, canAddMatching: true });
      expect(names('matching')).toEqual(['هدى']);
      expect(dialog.querySelector('.others')).toBeNull();
      expect(dialog.textContent).not.toContain('علي');
    });

    it('is not offered to a Branch Manager when nothing is required, because nobody matches', async () => {
      const { button, card } = await open({
        ...team,
        ...READER,
        canAddMatching: true,
        requiredSpecializations: [],
      });
      expect(button('diagnosis.careTeam.add.action', card())).toBeUndefined();
    });

    it('marks nobody as outside specialization when nothing is required', async () => {
      const { dialog, names } = await openForm({ ...team, requiredSpecializations: [] }, [ali]);
      expect(names('others')).toEqual(['علي']);
      expect(dialog.querySelector('.matching')).toBeNull();
      expect(dialog.textContent).not.toContain('diagnosis.careTeam.add.othersHint');
    });

    it('searches by name, and says when nobody is found', async () => {
      const { dialog, names, search, requestTo, render } = await openForm();
      search(' علي ');
      const request = await requestTo(CANDIDATES);
      expect(request.request.params.get('search')).toBe('علي');
      request.flush([ali]);
      await render();
      expect(names('others')).toEqual(['علي']);
      expect(dialog.querySelector('.matching')!.textContent).toContain(
        'diagnosis.careTeam.add.noMatching',
      );

      search('لا أحد');
      (await requestTo(CANDIDATES)).flush([]);
      await render();
      expect(dialog.textContent).toContain('diagnosis.careTeam.add.none');
    });

    it('offers nobody from the first key until the answer', async () => {
      const { dialog, names, search, requestTo, render } = await openForm();
      const offered = () => [...names('matching'), ...names('others')];
      const status = () => dialog.querySelector('[role=status]')?.textContent?.trim();
      expect(offered()).toEqual(['هدى', 'علي']);
      search('h');
      await render();
      expect(offered()).toEqual([]);
      expect(status()).toBe('common.searching');
      const older = await requestTo(CANDIDATES);
      expect(offered()).toEqual([]);
      search('hu');
      await render();
      expect(older.cancelled).toBe(true);
      (await requestTo(CANDIDATES)).flush([huda]);
      await render();
      expect(offered()).toEqual(['هدى']);
      expect(status()).toBeUndefined();
    });

    it('says when only the first 50 are shown', async () => {
      const many = Array.from({ length: 50 }, (_, i) => ({
        ...ali,
        user: { ...ali.user, id: `n${i}` },
      }));
      const { dialog } = await openForm(team, many);
      expect(dialog.textContent).toContain('diagnosis.careTeam.add.limit');
    });

    it('can be tried again when the staff could not be loaded', async () => {
      const { dialog, names, search, requestTo, button, render } = await openForm();
      search('x');
      (await requestTo(CANDIDATES)).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      button('common.retry', dialog)!.click();
      expect(document.activeElement).toBe(dialog.querySelector('input[type=search]'));
      (await requestTo(CANDIDATES)).flush([huda]);
      await render();
      expect(names('matching')).toEqual(['هدى']);
    });

    it.each([
      [400, 'not_staff_of_branch'],
      [409, 'already_member'],
      [403, 'outside_specialization'],
      [403, 'not_allowed'],
    ])('closes, says why and loads the page again on %s %s', async (status, code) => {
      const { http, el, dialog, button, render } = await openForm();
      button('diagnosis.careTeam.add.one', dialog)!.click();
      http
        .expectOne(TEAM)
        .flush({ code: `diagnosis.care_team.${code}` }, { status, statusText: 'Refused' });
      const again = await vi.waitFor(() => http.expectOne(PAGE));
      again.flush(structuredClone(page));
      await render();
      http.expectOne(TEAM).flush(team);
      await render();
      expect(el.querySelector('[role=alert]')!.textContent).toContain(
        `diagnosis.errors.care_team.${code}`,
      );
    });

    it('stays open when the API could not be reached, so that it can be tried again', async () => {
      const { http, dialog, button, render } = await openForm();
      const add = () => button('diagnosis.careTeam.add.one', dialog)!;
      add().focus();
      add().click();
      await render();
      expectFocusWaitsOn('diagnosis.careTeam.add.one');
      add().click();
      tryToClose();
      await render();
      // One that closes is still there until its animation has ended.
      const { openDialogs } = TestBed.inject(MatDialog);
      expect(openDialogs.map((d) => d.getState())).toEqual([MatDialogState.OPEN]);
      http.expectOne(TEAM).flush(null, { status: 503, statusText: 'Unavailable' });
      await render();
      add().click();
      http.expectOne(TEAM);
    });
  });
});
