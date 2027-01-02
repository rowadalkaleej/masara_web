import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectArrowsToFollow, expectFocusNotNowOn } from '@shared/testing';
import { OrderDialog } from './order-dialog';

describe('OrderDialog', () => {
  async function open(...ids: string[]) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              definitions: { order: { moved: 'definitions.order.moved {{name}} {{n}} {{count}}' } },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    const items = ids.map((id) => ({
      ...{ id, code: id, nameAr: id, nameEn: id, isActive: true },
    }));
    const closed = vi.fn();
    const data = { title: 'Order', items };
    TestBed.inject(MatDialog).open(OrderDialog, { data }).afterClosed().subscribe(closed);
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    const dialog = document.querySelector('app-order-dialog')!;
    const press = async (button: HTMLElement) => {
      button.focus();
      button.click();
      await settle();
    };
    return { dialog, press, closed };
  }

  it('has nothing to save until the order is another one, and says so', async () => {
    const { dialog, press, closed } = await open('a', 'b');
    const save = dialog.querySelector<HTMLElement>('button[matbutton=filled]')!;
    await press(save);
    expectFocusNotNowOn('definitions.order.save', 'common.nothingToSave');
    expect(closed).not.toHaveBeenCalled();

    await press(dialog.querySelector<HTMLElement>('[aria-label^="definitions.order.down"]')!);
    await press(save);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledExactlyOnceWith(['b', 'a']));
  });

  it('keeps the focus on the entry that is moved, and says where it is', async () => {
    const { dialog, press } = await open('a', 'b', 'c');
    const order = () => [...dialog.querySelectorAll('.name')].map((n) => n.textContent.trim());
    await expectArrowsToFollow(press, order, ['a', 'b', 'c']);
    const said = document.querySelector('.cdk-live-announcer-element')!;
    expect(said.textContent).toBe('definitions.order.moved a 3 3');
  });
});
