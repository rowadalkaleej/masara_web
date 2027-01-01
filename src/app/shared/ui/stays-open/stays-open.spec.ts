import { Component, Type, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { pressEscape } from '@shared/testing';
import { closesByButtonOnly, staysOpenWhile } from './stays-open';

@Component({ selector: 'app-part-that-saves', template: '' })
class PartThatSaves {
  readonly saving = input.required<boolean>();

  constructor() {
    staysOpenWhile(() => this.saving());
  }
}

/** Only its part has a reason. */
@Component({
  selector: 'app-dialog-around-part',
  imports: [PartThatSaves],
  template: `
    @if (hasPart()) {
      <app-part-that-saves [saving]="partSaves()" />
    }
  `,
})
class DialogAroundPart {
  readonly hasPart = signal(true);
  readonly partSaves = signal(false);
}

@Component({
  selector: 'app-test-dialog',
  imports: [PartThatSaves],
  template: '<app-part-that-saves [saving]="partSaves()" />',
})
class TestDialog {
  readonly partSaves = signal(false);
  readonly saving = signal(false);
  readonly text = new FormControl('');

  constructor() {
    staysOpenWhile(() => this.saving());
    closesByButtonOnly(this.text);
  }
}

const ways = [
  ['Escape', pressEscape],
  ['a click outside', () => document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click()],
] as const;

describe.each(ways)('with %s', (_, tryToClose) => {
  let isClosed: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
  });

  async function open<T>(dialog: Type<T>, config?: MatDialogConfig): Promise<T> {
    const ref = TestBed.inject(MatDialog).open(dialog, config);
    isClosed = false;
    ref.afterClosed().subscribe(() => (isClosed = true));
    await settle();
    return ref.componentInstance;
  }

  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }

  async function closes(): Promise<boolean> {
    tryToClose();
    await settle();
    return isClosed;
  }

  it('a dialog closes after it has saved, and not meanwhile', async () => {
    const dialog = await open(TestDialog);
    dialog.saving.set(true);
    expect(await closes()).toBe(false);
    dialog.saving.set(false);
    expect(await closes()).toBe(true);
  });

  it('one that was opened with disableClose never closes', async () => {
    const dialog = await open(TestDialog, { disableClose: true });
    dialog.saving.set(true);
    await settle();
    dialog.saving.set(false);
    expect(await closes()).toBe(false);
  });

  it('one closes only once no part of it saves either', async () => {
    const dialog = await open(TestDialog);
    dialog.saving.set(true);
    dialog.partSaves.set(true);
    await settle();
    dialog.saving.set(false);
    expect(await closes()).toBe(false);

    dialog.saving.set(true);
    dialog.partSaves.set(false);
    await settle();
    expect(await closes()).toBe(false);

    dialog.saving.set(false);
    expect(await closes()).toBe(true);
  });

  it('one closes when the part that saved is gone', async () => {
    const dialog = await open(DialogAroundPart);
    dialog.partSaves.set(true);
    await settle();
    expect(await closes()).toBe(false);
    dialog.hasPart.set(false);
    await settle();
    expect(await closes()).toBe(true);
  });

  it('one with something typed in it stays open, also after a save that failed', async () => {
    const dialog = await open(TestDialog);
    dialog.text.markAsDirty();
    expect(await closes()).toBe(false);
    dialog.saving.set(true);
    await settle();
    dialog.saving.set(false);
    expect(await closes()).toBe(false);
    dialog.text.reset();
    expect(await closes()).toBe(true);
  });

  it('one that saves closes by itself', async () => {
    const dialog = await open(TestDialog);
    dialog.saving.set(true);
    TestBed.inject(MatDialog).closeAll();
    await settle();
    expect(isClosed).toBe(true);
  });
});

it('a dialog refuses a `disableClose` that is set by hand, which would undo its reasons', async () => {
  TestBed.inject(MatDialog).open(TestDialog);
  const [ref] = TestBed.inject(MatDialog).openDialogs;
  expect(() => (ref.disableClose = true)).toThrow(TypeError);
});
