import { TestRequest } from '@angular/common/http/testing';
import { afterEach, beforeEach, vi } from 'vitest';
import { IepSessionRecord } from '../data-access/session-models';
import { API, openIep } from './open-iep';
import { withRecord } from './session-data';

export const SESSION = `${API}/sessions/x3`;
export const RECORD = `${SESSION}/record`;

export const words = (el: Element | null | undefined) =>
  el?.textContent
    ?.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Tuesday 7 April 2026. The time goes on by itself too, slowly, so that the pages can render. */
export const useSessionClock = () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      now: new Date('2026-04-07T08:00:00Z'),
      shouldAdvanceTime: true,
    }),
  );
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });
};

export const refusedWith = (code: string, status = 409, rest: object = {}) =>
  [
    { code, ...rest },
    { status, statusText: 'Refused' },
  ] as const;
/** No answer came. */
export const NO_ANSWER = [null, { status: 0, statusText: 'Unknown Error' }] as const;

/** Opens the page of session 3, and has what a person does on its board. */
export async function openSession(session: IepSessionRecord) {
  const page = await openIep('/iep/sessions/x3');
  page.http.expectOne(SESSION).flush(session);
  await page.render();
  const { el, http, render } = page;
  const card = (text: string) =>
    [...el.querySelectorAll<HTMLElement>('app-objective-card, .to-read')].find((c) =>
      c.textContent!.includes(text),
    )!;
  const exactly = (text: string, root: ParentNode) =>
    [...root.querySelectorAll('button')].find((b) => words(b) === text)!;
  return {
    ...page,
    card,
    exactly,
    result: (text: string) => words(card(text).querySelector('.result, app-result-text strong')),
    /** On the card with this text, the button that says exactly this. */
    tap: (text: string, button: string) => page.click(exactly(button, card(text))),
    /** What the page says of the saving. */
    state: () => words(el.querySelector('.saved'))?.replace('iep.record.saveStates.', ''),
    said: () => words(el.querySelector('app-session-page > [role=status]')),
    title: () => words(el.querySelector('h2')),
    pass: async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await render();
    },
    /** The one save that is on its way. */
    save: () => http.expectOne(RECORD),
    /** The API takes what was sent. */
    take: async (
      sent: TestRequest,
      before: IepSessionRecord,
      extra?: Partial<IepSessionRecord>,
    ) => {
      const saved = withRecord(before, sent.request.body.record, extra);
      sent.flush(saved);
      await render();
      return saved;
    },
    fail: async (sent: TestRequest) => {
      sent.flush(...NO_ANSWER);
      await render();
    },
    /** What was sent of the objectives with a result, by their id. */
    sent: ({ request }: TestRequest) =>
      Object.fromEntries(
        (request.body.record.results as Record<string, unknown>[]).flatMap(
          ({ objectiveId, score, quantity, correct, attempts }) => {
            const value = score ?? quantity ?? (attempts ? `${correct}/${attempts}` : null);
            return value === null ? [] : [[objectiveId, value]];
          },
        ),
      ),
  };
}
export type OpenedSession = Awaited<ReturnType<typeof openSession>>;
