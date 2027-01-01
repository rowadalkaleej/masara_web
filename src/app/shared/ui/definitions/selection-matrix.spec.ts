import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusWaitsOn } from '../../testing';
import { ConfirmService } from '../confirm-dialog/confirm.service';
import { MatrixSelection, SelectionMatrix } from './selection-matrix';

const row = (id: string, code: string) => ({
  id,
  code,
  nameAr: code,
  nameEn: code,
  isActive: true,
  parentId: null,
  sequence: 0,
});
const branch = (id: string, code: string, canManage = true) => ({
  id,
  code,
  nameAr: code,
  nameEn: code,
  isActive: true,
  canManage,
});

describe('SelectionMatrix', () => {
  async function setup(cells: MatrixSelection[], branches = [branch('b1', 'RYD')]) {
    const ask = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [
        SelectionMatrix,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [{ provide: ConfirmService, useValue: { ask } }],
    });
    const fixture = TestBed.createComponent(SelectionMatrix);
    fixture.componentRef.setInput('rows', [row('d1', 'SPEECH'), row('d2', 'OT')]);
    fixture.componentRef.setInput('branches', branches);
    fixture.componentRef.setInput('cells', cells);
    fixture.detectChanges();
    await fixture.whenStable();
    const saved: MatrixSelection[][] = [];
    fixture.componentInstance.save.subscribe((c) => saved.push(c));
    const el = fixture.nativeElement as HTMLElement;
    const cell = (code: string, of = 'RYD') =>
      el.querySelector<HTMLButtonElement>(`[data-cell="${of}:${code}"]`)!;
    return { fixture, el, cell, ask, saved };
  }

  it('cycles a cell and saves only real changes after the summary confirm', async () => {
    const { fixture, el, cell, ask, saved } = await setup([
      { branchId: 'b1', definitionId: 'd2', status: 'Available' },
    ]);

    cell('SPEECH').click(); // none → Available
    cell('OT').click(); // Available → Temporarily unavailable
    cell('OT').click(); // → Discontinued
    fixture.detectChanges();

    const saveButton = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('common.save'),
    )!;
    saveButton.click();
    await fixture.whenStable();

    expect(ask).toHaveBeenCalledWith(
      expect.objectContaining({ params: { added: 1, unavailable: 0, discontinued: 1 } }),
    );
    expect(saved).toEqual([
      [
        { branchId: 'b1', definitionId: 'd1', status: 'Available' },
        { branchId: 'b1', definitionId: 'd2', status: 'Discontinued' },
      ],
    ]);
  });

  it('shows no save bar when a cell returns to its saved state', async () => {
    const { fixture, el, cell } = await setup([
      { branchId: 'b1', definitionId: 'd1', status: 'Available' },
    ]);
    for (let i = 0; i < 3; i++) cell('SPEECH').click(); // back to Available
    fixture.detectChanges();
    expect(el.textContent).not.toContain('common.save');
  });

  it.each(['definitions.matrix.discard', 'common.save'])(
    'gives the focus to the first cell once the changes are gone: %s',
    async (name) => {
      const { fixture, el, cell, saved } = await setup([]);
      cell('OT').click();
      fixture.detectChanges();
      const button = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(name))!;
      button.focus();
      button.click();
      await fixture.whenStable();
      if (name === 'common.save') {
        expect(saved).toHaveLength(1);
        fixture.componentRef.setInput('saving', true);
        await fixture.whenStable();
        expectFocusWaitsOn(name);
        fixture.componentRef.setInput('saving', false);
        fixture.componentInstance.reset();
        await fixture.whenStable();
      }
      expect(button.isConnected).toBe(false);
      expect(document.activeElement).toBe(cell('SPEECH'));
    },
  );

  it('gives it to the first cell that can be changed when the first branch is not theirs', async () => {
    const { fixture, el, cell } = await setup(
      [],
      [branch('b2', 'JED', false), branch('b1', 'RYD')],
    );
    cell('OT').click();
    fixture.detectChanges();
    expect(cell('SPEECH', 'JED').disabled).toBe(true);
    const discard = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('definitions.matrix.discard'),
    )!;
    discard.focus();
    discard.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(cell('SPEECH'));
  });

  it('leaves a cell the focus while the changes are being saved, and does not change it', async () => {
    const { fixture, cell } = await setup([]);
    cell('OT').click();
    cell('OT').focus();
    fixture.componentRef.setInput('saving', true);
    await fixture.whenStable();
    expectFocusWaitsOn('OT');
    cell('OT').click();
    await fixture.whenStable();
    expect(cell('OT').getAttribute('aria-label')).toContain('status.Available');
  });

  it('keeps the changes while they are being saved, also when "Discard" is pressed', async () => {
    const { fixture, el, cell } = await setup([]);
    cell('OT').click();
    fixture.componentRef.setInput('saving', true);
    await fixture.whenStable();
    const discard = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('definitions.matrix.discard'),
    )!;
    discard.focus();
    expectFocusWaitsOn('definitions.matrix.discard');
    discard.click();
    await fixture.whenStable();
    expect(discard.isConnected).toBe(true);
  });

  it('keeps what Tab reaches from behind the bar that stays at the bottom', async () => {
    const { fixture, el, cell } = await setup([]);
    cell('SPEECH').click();
    fixture.detectChanges();
    expect(el.querySelector('.bar')!.classList).toContain('in-reach');
  });
});
