import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusNotNowOn } from '@shared/testing';
import { OrderDialog } from './order-dialog';

describe('OrderDialog', () => {
  it('has nothing to save until the order is another one, and says so', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    const items = ['a', 'b'].map((id) => ({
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
    const save = dialog.querySelector<HTMLElement>('button[matbutton=filled]')!;
    await press(save);
    expectFocusNotNowOn('definitions.order.save', 'common.nothingToSave');
    expect(closed).not.toHaveBeenCalled();

    await press(dialog.querySelector<HTMLElement>('[aria-label^="definitions.order.down"]')!);
    await press(save);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledExactlyOnceWith(['b', 'a']));
  });
});
