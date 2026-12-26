import { vi } from 'vitest';
import { SectionDetails } from '../data-access/section-models';
import { openDiagnosis } from './open-diagnosis';
import { API, audiogram, iqTest, section, type } from './sections';

export const SECTION = `${API}/sections/sec1`;
const TOOLS = `${SECTION}/tool-options`;

/** Opens the page of the section `sec1`, as the API answers it. */
export async function openSectionPage(answer: SectionDetails = section) {
  const opened = await openDiagnosis('/diagnosis/sections/sec1');
  const { http, el, render } = opened;
  http.expectOne(SECTION).flush(answer);
  await render();
  if (answer.canFill) http.expectOne(TOOLS).flush([iqTest, audiogram]);
  await render();
  const field = <T extends HTMLElement = HTMLInputElement>(selector: string) =>
    el.querySelector<T>(selector)!;
  return {
    ...opened,
    field,
    items: () => [...el.querySelectorAll<HTMLElement>('app-section-items .item')],
    alert: () => el.querySelector('[role=alert]')?.textContent ?? '',
    write: async (selector: string, value: string) => {
      type(field<HTMLTextAreaElement>(selector), value);
      await render();
    },
    save: async () => {
      field<HTMLButtonElement>('button[type=submit]').click();
      await render();
    },
    /** The next request that reads the section again. */
    readAgain: async (latest: SectionDetails) => {
      const again = await vi.waitFor(() =>
        http.expectOne((r) => r.method === 'GET' && r.url === SECTION),
      );
      again.flush(latest);
      await render();
    },
  };
}

/** Matches the save of the whole form. */
export const putSection = (r: { method: string; url: string }) =>
  r.method === 'PUT' && r.url === SECTION;
