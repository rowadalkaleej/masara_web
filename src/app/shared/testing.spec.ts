import {
  canBePressed,
  expectFocusNotNowOn,
  expectFocusOn,
  expectFocusWaitsOn,
  tryToClose,
} from './testing';

describe('expectFocusOn', () => {
  function show(html: string) {
    const page = document.createElement('div');
    page.innerHTML = html;
    document.body.append(page);
    onTestFinished(() => page.remove());
    return (selector: string) => page.querySelector<HTMLElement>(selector)!;
  }

  it('gives the element that has the focus, by a part of its text', () => {
    const find = show('<h2 tabindex="-1">Speech therapy, twice a week</h2>');
    find('h2').focus();
    expect(expectFocusOn('Speech therapy')).toBe(find('h2'));
  });

  it('knows a button without a text by its label', () => {
    const find = show('<button aria-label="Remove Mona"><i>close</i></button>');
    find('button').focus();
    expect(expectFocusOn('Remove Mona')).toBe(find('button'));
  });

  it('fails when the focus is lost, also when the page has the text', () => {
    const find = show('<h2>Speech therapy</h2><button>Remove</button>');
    find('button').focus();
    find('button').remove();
    expect(() => expectFocusOn('Speech therapy')).toThrow(
      'The focus should be on "Speech therapy", but nothing on the page has it',
    );
  });

  it('fails when a whole dialog has it', () => {
    const find = show('<div role="dialog" tabindex="-1">Speech therapy</div>');
    find('div').focus();
    expect(() => expectFocusOn('Speech therapy')).toThrow(
      'The focus should be on "Speech therapy", but the whole dialog has it',
    );
  });

  it('says what has it instead', () => {
    const find = show('<h2>Speech therapy</h2><button class="add">Add\n  a service</button>');
    find('button').focus();
    expect(() => expectFocusOn('Speech therapy')).toThrow(
      'The focus should be on "Speech therapy", but <button class="add"> has it: "Add a service"',
    );
  });
});

describe('expectFocusWaitsOn', () => {
  function focusOn(attributes: string) {
    const page = document.createElement('div');
    page.innerHTML = `<button>Remove</button>`;
    document.body.append(page);
    onTestFinished(() => page.remove());
    const button = page.querySelector('button')!;
    button.focus();
    if (attributes) button.setAttribute(attributes, 'true');
  }

  it('takes a button that keeps the focus and cannot be pressed', () => {
    focusOn('aria-disabled');
    expect(() => expectFocusWaitsOn('Remove')).not.toThrow();
  });

  it('fails for a button that a browser takes the focus from', () => {
    focusOn('disabled');
    expect(() => expectFocusWaitsOn('Remove')).toThrow(
      '"Remove" is disabled, so it loses the focus in a browser',
    );
  });

  it('fails for a button that can be pressed again', () => {
    focusOn('');
    expect(() => expectFocusWaitsOn('Remove')).toThrow(
      '"Remove" does not wait: it can be pressed again',
    );
  });
});

describe('expectFocusNotNowOn', () => {
  function focusOn(attributes: string) {
    const page = document.createElement('div');
    page.innerHTML = `<button ${attributes}>Save</button><p id="why">Nothing to save</p>`;
    document.body.append(page);
    onTestFinished(() => page.remove());
    page.querySelector('button')!.focus();
  }

  it('takes a button that keeps the focus and says why', () => {
    focusOn('aria-disabled="true" aria-describedby="why"');
    expect(() => expectFocusNotNowOn('Save', 'Nothing to save')).not.toThrow();
  });

  it.each([
    ['aria-disabled="true"', '"Save" should say "Nothing to save", but says ""'],
    [
      'aria-disabled="true" aria-describedby="why why"',
      '"Save" should say "Nothing to save", but says "Nothing to save Nothing to save"',
    ],
    ['aria-describedby="why"', '"Save" does not wait: it can be pressed again'],
  ])('fails for a button with %s', (attributes, message) => {
    focusOn(attributes);
    expect(() => expectFocusNotNowOn('Save', 'Nothing to save')).toThrow(message);
  });
});

describe('canBePressed', () => {
  it.each([
    ['<button>Save</button>', true],
    ['<button aria-disabled="false">Save</button>', true],
    ['<button disabled>Save</button>', false],
    ['<button aria-disabled="true">Save</button>', false],
  ])('%s: %s', (html, expected) => {
    const page = document.createElement('div');
    page.innerHTML = html;
    expect(canBePressed(page.firstElementChild!)).toBe(expected);
  });
});

describe('tryToClose', () => {
  it('fails when there is no button to press, and does not pass as a dialog that stays open', () => {
    expect(() => tryToClose()).toThrow('No dialog with a button to close is open');
  });
});
