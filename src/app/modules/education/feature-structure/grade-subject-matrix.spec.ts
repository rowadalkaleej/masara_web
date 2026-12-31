import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { openEducation } from '../feature-teachers/testing';

const entry = (id: string, parentId: string | null = null) => ({
  ...{ id, code: id.toUpperCase(), nameAr: id, nameEn: id, parentId, sequence: 1 },
  ...{ isActive: true, isEffectivelyActive: true },
});

describe('the subjects of the grades', () => {
  it('give the focus to the first cell when the changes are discarded', async () => {
    const { el, tick } = await openEducation('/education/grade-subjects', [
      'education.structure.view',
      'education.structure.manage',
    ]);
    const http = TestBed.inject(HttpTestingController);
    const lists: Record<string, object[]> = {
      '/stages/lookup': [entry('st1')],
      '/grades/lookup': [entry('gr1', 'st1')],
      '/subjects/lookup': [entry('ar'), entry('en')],
    };
    for (let i = 0; i < 3; i++) {
      http
        .match(() => true)
        .filter((r) => !r.cancelled)
        .forEach((r) =>
          r.flush(Object.entries(lists).find(([url]) => r.request.url.endsWith(url))?.[1] ?? []),
        );
      await tick();
    }
    const cell = (code: string) => el.querySelector<HTMLElement>(`[data-cell="${code}"]`)!;
    cell('GR1:EN').click();
    await tick();
    const discard = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('definitions.matrix.discard'),
    )!;
    discard.focus();
    discard.click();
    await tick();
    expect(discard.isConnected).toBe(false);
    expect(document.activeElement).toBe(cell('GR1:AR'));
  });
});
