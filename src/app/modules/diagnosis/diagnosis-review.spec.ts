import { APPROVE, DIAGNOSIS, openReview as open } from './testing/open-review';
import { choose, diagnosis } from './testing/sections';

const T = 'diagnosis.approval';

describe('the review of a Submitted educational diagnosis', () => {
  it('shows every proposed decision in order, with its score and who proposed it', async () => {
    const { el, row, decided, priority } = await open();
    expect([...el.querySelectorAll('[data-item]')].map((r) => r.getAttribute('data-item'))).toEqual(
      ['i1', 'i2', 'i3', 'i4'],
    );
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent!.trim())).toEqual([
      'النطق',
      'الحركة',
      `${T}.result`,
    ]);
    expect(row('i1').textContent).toContain('يسمي الصور');
    expect(row('i1').textContent).toContain('4');
    expect(row('i1').textContent).toContain('منى');
    expect(row('i1').textContent).toContain('09/03/2026');
    expect(row('i2').textContent).toContain('9.5');
    expect(row('i2').textContent).toContain('15');
    expect(row('i4').textContent).toContain('diagnosis.sections.items.answers.Yes');

    expect(['i1', 'i2', 'i3', 'i4'].map(decided)).toEqual([
      'AddToIep',
      'Monitor',
      null,
      'AddToIep',
    ]);
    expect(['i1', 'i2', 'i3', 'i4'].map((id) => priority(id).value)).toEqual(['1', '2', '', '']);
    expect(row('i1').querySelector('textarea')!.value).toBe('Seen at home');
    expect(el.textContent).toContain('Longer sentences');
  });

  it('marks an item without a proposal, and only that one', async () => {
    const { row } = await open();
    expect(row('i3').textContent).toContain(`${T}.noProposal`);
    for (const id of ['i1', 'i2', 'i4']) {
      expect(row(id).textContent).not.toContain(`${T}.noProposal`);
    }
  });

  it('shows the categories of the medical diagnoses as a hint, and preselects nothing', async () => {
    const { el, field } = await open();
    const hint = field('.medical-categories').textContent!;
    expect(hint).toContain('اضطراب طيف التوحد');
    expect(hint).toContain('حسي');
    expect(field('#approval-category').value).toBe('');
    expect(field('#approval-degree').textContent!.trim()).toBe('—');
    expect(el.querySelectorAll('#approval-outcome input:checked')).toHaveLength(0);
  });

  it("leads from the student's name to their diagnosis page, in a new tab so that the choices stay", async () => {
    const { el } = await open();
    const link = el.querySelector('dl a[href="/diagnosis/students/s1"]')!;
    expect(link.textContent).toContain('طالب');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('says that nothing is saved before the approval', async () => {
    const { el } = await open();
    expect(el.textContent).toContain(`${T}.nothingSaved`);
  });

  it('approves everything at once, after a confirmation that it is final', async () => {
    const opened = await open();
    const { http, el, asked, field, row, render, requestTo } = opened;
    await opened.decide('i1', 'Monitor');
    await opened.write(opened.priority('i1'), '3');
    await opened.write(row('i1').querySelector('textarea')!, ' Later ');
    await opened.decide('i3', 'NoAction');
    await opened.decide('i4', 'NoAction');
    await opened.category();
    await choose(field('#approval-degree'), `${T}.degrees.Moderate`, render);
    await opened.write(field<HTMLTextAreaElement>('#approval-recommendations'), ' Small groups ');
    await opened.outcome('Eligible');
    http.expectNone(APPROVE);

    await opened.approve();
    expect(asked.map((a) => a.messageKey)).toEqual([`${T}.confirmMessage`]);
    const request = http.expectOne(APPROVE);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"11"');
    expect(request.request.body).toEqual({
      categoryId: 'c1',
      degree: 'Moderate',
      recommendations: 'Small groups',
      outcome: 'Eligible',
      reviewDate: null,
      decisions: [
        { itemId: 'i1', decision: 'Monitor', priority: 3, note: 'Later', isNoteInternal: true },
        { itemId: 'i2', decision: 'Monitor', priority: 2, note: null, isNoteInternal: false },
        { itemId: 'i3', decision: 'NoAction', priority: null, note: null, isNoteInternal: false },
        { itemId: 'i4', decision: 'NoAction', priority: null, note: null, isNoteInternal: false },
      ],
    });

    request.flush({ ...diagnosis, state: 'Approved', canEdit: false });
    await render();
    (await requestTo(DIAGNOSIS)).flush({ ...diagnosis, state: 'Approved', canEdit: false });
    await render();
    expect(el.textContent).toContain('diagnosis.educational.states.Approved');
    // Nothing is unsaved any more, so leaving the review asked nothing.
    expect(asked).toHaveLength(1);
  });
});
