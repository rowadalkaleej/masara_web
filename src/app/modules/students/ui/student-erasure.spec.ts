import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SP } from '../data-access/permissions';
import { BASE, DECIDES, openStudentFile, pageOf, request, setUp } from '../feature-erasure/testing';

const RECORD = `${BASE}/s1/erasure-requests`;

describe('erasure on the student file', () => {
  async function open({
    permissions = DECIDES as readonly string[],
    requests = [] as (typeof request)[],
    holds = [] as object[],
    dateOfBirth = '2016-03-10',
  } = {}) {
    const { http, asked } = await setUp({ permissions });
    const on = await openStudentFile(http, { dateOfBirth });
    await on.answer(`${BASE}/erasure-requests`, pageOf(...requests));
    if (permissions.includes(SP.erasureDecide)) await on.answer(`${BASE}/erasure-holds`, holds);
    return { ...on, http, asked };
  }

  it('offers who records a request nothing about holds', async () => {
    const { offered, http } = await open({ permissions: [SP.erasureRequest] });
    expect(await offered()).toEqual(['students.erasure.request.record']);
    http.expectNone(`${BASE}/erasure-holds`);
  });

  it('leads to the request that is open, in place of recording another', async () => {
    const { offered, choose } = await open({ requests: [request] });
    expect(await offered()).toEqual([
      ...['students.erasure.request.isOpen', 'students.erasure.hold.action'],
    ]);
    await choose('request.isOpen');
    expect(TestBed.inject(Router).url).toBe('/students/erasure');
  });

  it('records a request of a guardian', async () => {
    const { choose, answer, tick, type, submit, sent, settle, dialog, http } = await open();
    await choose('request.record');
    await answer(`${BASE}/s1/parents`, [{ userId: 'g1', parent: { fullName: 'خالد محمد' } }]);
    await submit();
    http.expectNone(RECORD);
    await tick('input[value=Guardian]');
    expect(dialog().querySelector('#erasure-proof')).toBeNull();
    dialog().querySelector<HTMLElement>('#erasure-guardian')!.click();
    await settle();
    await tick('mat-option');
    await type('#erasure-contact', '0551234567');
    await submit();
    expect((await sent(RECORD)).request.body).toEqual({
      askedBy: 'Guardian',
      guardianUserId: 'g1',
      name: null,
      relation: null,
      contact: '0551234567',
      guardianshipProof: null,
    });
  });

  it('asks for the proof of the guardianship once the student is 18, but not of the student', async () => {
    const { choose, answer, tick, type, submit, sent, dialog, http } = await open({
      dateOfBirth: '2005-01-01',
    });
    await choose('request.record');
    await answer(`${BASE}/s1/parents`, []);
    await tick('input[value=Student]');
    expect(dialog().querySelector('#erasure-proof')).toBeNull();
    await tick('input[value=FormerGuardian]');
    await type('#erasure-name', 'Aunt Noura');
    await type('#erasure-relation', 'Aunt');
    await submit();
    http.expectNone(RECORD);
    await type('#erasure-proof', 'Court document');
    await submit();
    expect((await sent(RECORD)).request.body).toMatchObject({
      askedBy: 'FormerGuardian',
      name: 'Aunt Noura',
      relation: 'Aunt',
      guardianshipProof: 'Court document',
    });
  });

  it('asks for the proof when the API does, whatever age was counted here', async () => {
    const page = await open();
    await page.choose('request.record');
    await page.answer(`${BASE}/s1/parents`, []);
    await page.tick('input[value=FormerGuardian]');
    await page.type('#erasure-name', 'Aunt Noura');
    await page.type('#erasure-relation', 'Aunt');
    await page.submit();
    expect(page.dialog().querySelector('#erasure-proof')).toBeNull();
    (await page.sent(RECORD)).flush(
      { code: 'students.erasure_requests.proof_required', title: '' },
      { status: 400, statusText: '' },
    );
    await page.settle();
    expect(page.dialog().textContent).toContain('erasure_requests.proof_required');
    await page.type('#erasure-proof', 'Court document');
    await page.submit();
    expect((await page.sent(RECORD)).request.body.guardianshipProof).toBe('Court document');
  });

  it('shows the hold that stands, with its reason, and lifts it', async () => {
    const { el, choose, sent, answer, offered, asked } = await open({
      holds: [{ reason: 'CourtCase' }],
    });
    expect(el.querySelector('.meta')!.textContent).toContain('hold.stands');
    expect(await offered()).toEqual([
      'students.erasure.request.record',
      'students.erasure.hold.lift',
    ]);
    await choose('hold.lift');
    expect(asked).toHaveLength(1);
    (await sent(`${BASE}/s1/erasure-hold/lift`)).flush(null);
    await answer(`${BASE}/erasure-holds`, []);
    expect(await offered()).toEqual([
      'students.erasure.request.record',
      'students.erasure.hold.action',
    ]);
    expect(el.textContent).not.toContain('hold.stands');
  });

  it('gives the focus back to the menu once a dialog is cancelled', async () => {
    const { el, choose, press, dialog, settle } = await open();
    await choose('hold.action');
    expect(dialog().contains(document.activeElement)).toBe(true);
    await press('common.cancel', dialog());
    await settle();
    expect(document.activeElement).toBe(el.querySelector('app-page-header [aria-haspopup=menu]'));
  });
});
