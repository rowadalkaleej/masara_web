import { ChangeDetectionStrategy, Component, signal, viewChildren } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { PageHeader } from '../page-header/page-header';
import { focusAfterRemoval } from './removal-focus';

/** A card with a list. Without a title and without "Add" it has only its rows. */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hasTitle()) {
      <h2 tabindex="-1" data-after-removal="title">Card</h2>
    }
    @for (row of rows(); track row) {
      @if (row !== moved()) {
        <button data-removes [id]="'row-' + row" [disabled]="row === off()">{{ row }}</button>
      }
    }
    @if (moved(); as row) {
      <button data-removes [id]="'row-' + row">{{ row }}</button>
    }
    @if (add(); as state) {
      <button data-after-removal="add" [disabled]="state === 'off'">Add</button>
    }
  `,
})
class Card {
  readonly rows = signal(['1', '2', '3']);
  readonly off = signal('');
  /** Stands at the end, under a title of its own. */
  readonly moved = signal('');
  readonly hasTitle = signal(true);
  readonly add = signal<'on' | 'off' | null>('on');

  constructor() {
    focusAfterRemoval(() => [this.rows(), this.moved()]);
  }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Card, PageHeader],
  template: `
    <app-page-header title="Page" />
    <app-card />
    <app-card />
    <input />
  `,
})
class Page {
  readonly cards = viewChildren(Card);
}

/** Two lists in one component. The rows of the second stand after those of the first. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (row of guardians(); track row) {
      <button data-removes="guardians">{{ row }}</button>
    }
    @for (row of schools(); track row) {
      <button data-removes="schools">{{ row }}</button>
    }
    <button data-after-removal="add" data-removal-list="guardians">Add guardian</button>
    <span data-after-removal="add" data-removal-list="schools"><input /></span>
  `,
})
class NamedLists {
  readonly guardians = signal(['g1', 'g2']);
  readonly schools = signal(['s1', 's2']);

  constructor() {
    focusAfterRemoval(() => [this.guardians(), this.schools()]);
  }
}

describe('focusAfterRemoval', () => {
  const press = (button: HTMLElement) => {
    button.focus();
    button.click();
  };

  async function openPage() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const [card, other] = fixture.componentInstance.cards();
    const [cardEl, otherEl] = el.querySelectorAll<HTMLElement>('app-card');
    const button = (name: string, within = cardEl) =>
      [...within.querySelectorAll('button')].find((b) => b.textContent === name)!;
    return {
      ...{ el, card, other, cardEl, otherEl, button },
      /** Presses the button of the row, which is gone then. */
      remove: async (row: string, of = card, within = cardEl) => {
        press(button(row, within));
        of.rows.update((rows) => rows.filter((r) => r !== row));
        await fixture.whenStable();
      },
      stable: () => fixture.whenStable(),
    };
  }

  it('gives the focus to the button of the next row', async () => {
    const { button, remove } = await openPage();
    await remove('2');
    expect(document.activeElement).toBe(button('3'));
  });

  it('gives it to the button that adds one after the last row, not to a row before', async () => {
    const { button, remove } = await openPage();
    await remove('3');
    expect(document.activeElement).toBe(button('Add'));
  });

  it('gives it to the title when nothing can be added', async () => {
    const { card, cardEl, remove } = await openPage();
    card.add.set(null);
    await remove('3');
    expect(document.activeElement).toBe(cardEl.querySelector('h2'));
  });

  it('gives it to the title of the page when the list has none', async () => {
    const { card, el, remove } = await openPage();
    card.add.set(null);
    card.hasTitle.set(false);
    await remove('3');
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });

  it('gives it to the same row when that is drawn again in another place', async () => {
    const { card, cardEl, stable } = await openPage();
    const row = (id: string) => cardEl.querySelector<HTMLElement>(`#row-${id}`)!;
    const before = row('1');
    press(before);
    card.moved.set('1');
    await stable();
    expect(before.isConnected).toBe(false);
    expect(document.activeElement).toBe(row('1'));
  });

  it('leaves out a row that is disabled', async () => {
    const { card, button, remove } = await openPage();
    card.off.set('2');
    await remove('1');
    expect(document.activeElement).toBe(button('3'));
  });

  it('leaves out the button that adds one while it is disabled', async () => {
    const { card, cardEl, remove } = await openPage();
    card.add.set('off');
    await remove('3');
    expect(document.activeElement).toBe(cardEl.querySelector('h2'));
  });

  describe('leaves alone who went elsewhere before the row is gone:', () => {
    it('to a field', async () => {
      const { el, card, button, stable } = await openPage();
      press(button('2'));
      const field = el.querySelector('input')!;
      field.focus();
      card.rows.set(['1', '3']);
      await stable();
      expect(document.activeElement).toBe(field);
    });

    it('to a place on the page that takes no focus', async () => {
      const { card, button, stable } = await openPage();
      press(button('2'));
      button('2').blur();
      document.body.click();
      card.rows.set(['1', '3']);
      await stable();
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('stays in its own list when the page has two of them', async () => {
    const { other, otherEl, button, remove } = await openPage();
    await remove('3');
    expect(document.activeElement).toBe(button('Add'));
    await remove('2', other, otherEl);
    expect(document.activeElement).toBe(button('3', otherEl));
    await remove('3', other, otherEl);
    expect(document.activeElement).toBe(button('Add', otherEl));
  });

  it('stays in its own list when both are read again at the same moment', async () => {
    const { card, other, otherEl, button, stable } = await openPage();
    press(button('2', otherEl));
    card.rows.set(['1', '3']);
    other.rows.set(['1', '3']);
    await stable();
    expect(document.activeElement).toBe(button('3', otherEl));
  });

  describe('with a question over the page', () => {
    async function openQuestion() {
      const page = await openPage();
      press(page.button('2'));
      const overlay = document.createElement('div');
      overlay.className = 'cdk-overlay-container';
      const yes = overlay.appendChild(document.createElement('button'));
      document.body.append(overlay);
      onTestFinished(() => overlay.remove());
      press(yes);
      return { ...page, overlay, yes };
    }

    it('gives the focus to the next row once it is answered', async () => {
      const { card, overlay, button, stable } = await openQuestion();
      overlay.remove();
      card.rows.set(['1', '3']);
      await stable();
      expect(document.activeElement).toBe(button('3'));
    });

    it('takes no focus from it while it is open', async () => {
      const { card, yes, stable } = await openQuestion();
      card.rows.set(['1', '3']);
      await stable();
      expect(document.activeElement).toBe(yes);
    });
  });

  describe('with two named lists in one component', () => {
    async function openLists() {
      const fixture = TestBed.createComponent(NamedLists);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      const button = (name: string) =>
        [...el.querySelectorAll('button')].find((b) => b.textContent === name)!;
      return { el, lists: fixture.componentInstance, button, stable: () => fixture.whenStable() };
    }

    it('gives the focus to what adds one to the same list, not to a row of the other', async () => {
      const { lists, button, stable } = await openLists();
      press(button('g2'));
      lists.guardians.set(['g1']);
      await stable();
      expect(document.activeElement).toBe(button('Add guardian'));
    });

    it('gives it to the input inside, when a field adds one', async () => {
      const { el, lists, button, stable } = await openLists();
      press(button('s2'));
      lists.schools.set(['s1']);
      await stable();
      expect(document.activeElement).toBe(el.querySelector('input'));
    });
  });
});
