import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmService } from '@shared';
import { expectFocusOn, expectFocusWaitsOn } from '@shared/testing';
import { openEducation } from '../feature-teachers/testing';

const entry = (id: string, parentId: string | null = null) => ({
  ...{ id, code: id.toUpperCase(), nameAr: id, nameEn: id, parentId, sequence: 1 },
  ...{ isActive: true, isEffectivelyActive: true },
});

describe('the subjects of the grades', () => {
  async function openMatrix() {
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
    const press = async (name: string) => {
      const button = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(name))!;
      button.focus();
      button.click();
      await tick();
      return button;
    };
    return { el, http, tick, cell, press };
  }

  it('keep what Tab reaches from behind the bar that stays at the bottom', async () => {
    const { el } = await openMatrix();
    expect(el.querySelector('.bar')!.classList).toContain('in-reach');
  });

  it('give the focus to the first cell when the changes are discarded', async () => {
    const { cell, press } = await openMatrix();
    const discard = await press('definitions.matrix.discard');
    expect(discard.isConnected).toBe(false);
    expect(document.activeElement).toBe(cell('GR1:AR'));
  });

  it('give the focus to the first cell when the changes are saved, and leave it on "Save" when that fails', async () => {
    const ask = vi.spyOn(ConfirmService.prototype, 'ask').mockResolvedValue(true);
    onTestFinished(() => ask.mockRestore());
    const { http, tick, cell, press } = await openMatrix();
    const sent = () => http.expectOne((r) => r.method === 'PUT');
    const save = await press('common.save');
    expectFocusWaitsOn('common.save');
    sent().flush(null, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(expectFocusOn('common.save').getAttribute('aria-disabled')).not.toBe('true');

    await press('common.save');
    sent().flush(null);
    await tick();
    expect(save.isConnected).toBe(false);
    expect(document.activeElement).toBe(cell('GR1:AR'));
  });

  it('leave a cell the focus while the changes are being saved, and do not change it', async () => {
    const ask = vi.spyOn(ConfirmService.prototype, 'ask').mockResolvedValue(true);
    onTestFinished(() => ask.mockRestore());
    const { tick, cell, press } = await openMatrix();
    await press('common.save');
    cell('GR1:EN').focus();
    expectFocusWaitsOn('education.gradeSubjects.Mandatory');
    cell('GR1:EN').click();
    await tick();
    expectFocusOn('education.gradeSubjects.Mandatory');
  });
});
