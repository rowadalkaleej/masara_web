import { expectFocusOn } from './testing';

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
