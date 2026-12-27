import { HttpRequest } from '@angular/common/http';
import { TestRequest } from '@angular/common/http/testing';
import { openPlan } from './open-iep';

/** What the specs of the plan do on its page and in its dialogs. */

export type Opened = Awaited<ReturnType<typeof openPlan>>;

export const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');

export async function typeIn(p: Opened, id: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await p.render();
}
export async function choose(p: Opened, id: string, text: string) {
  await p.click(document.querySelector<HTMLElement>(`[id="${id}"]`));
  await p.click(
    [...document.querySelectorAll<HTMLElement>('mat-option')].find((o) =>
      o.textContent!.includes(text),
    ),
  );
}

export const checkboxOf = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('mat-checkbox')]
    .find((c) => c.textContent!.includes(text))!
    .querySelector('input')!;

/** The request that goes out a moment after what was typed. */
export async function requestTo(
  p: Opened,
  matches: (request: HttpRequest<unknown>) => boolean,
): Promise<TestRequest> {
  for (let i = 0; i < 300; i++) {
    const [asked] = p.http.match(matches);
    if (asked) return asked;
    await new Promise((resolve) => setTimeout(resolve, 10));
    await p.render();
  }
  throw new Error('There was no such request.');
}

/** The page is there once its code has loaded. */
export async function arrivedAt(
  { router, render }: Pick<Opened, 'router' | 'render'>,
  url: string,
): Promise<void> {
  for (let i = 0; i < 300 && router.url !== url; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    await render();
  }
  if (router.url !== url) throw new Error(`The page is still ${router.url}.`);
}

/** The dialog is gone once its animation has ended. */
export async function dialogGone(p: Opened) {
  for (let i = 0; i < 100 && dialog(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    await p.render();
  }
  if (dialog()) throw new Error('The dialog is still open.');
}
