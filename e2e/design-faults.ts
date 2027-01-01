import { Page, expect } from '@playwright/test';

/** The design rules that only a browser can see, held against the page as it stands: each fault with its place. */
export function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}.${el.className?.toString().split(' ')[0] ?? ''} «${(el.textContent ?? '').trim().slice(0, 40)}»`;
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      found.push(`the page is ${root.scrollWidth - root.clientWidth} px too wide`);
    }
    // Material draws a field for the direction of the page: another one around it tears the border.
    for (const field of document.querySelectorAll('mat-form-field')) {
      if (getComputedStyle(field).direction !== root.dir) found.push(`direction of ${name(field)}`);
    }
    // A value stands under its label. Only its characters run left to right where they are English, numbers or codes.
    const typed = 'input:not([type=checkbox], [type=radio], [type=file], [type=hidden]), textarea';
    for (const input of document.querySelectorAll<HTMLElement>(typed)) {
      const { direction, textAlign } = getComputedStyle(input);
      const side = { start: ['left', 'right'], end: ['right', 'left'] }[textAlign];
      const stands = side ? side[direction === 'rtl' ? 1 : 0] : textAlign;
      if (stands !== (root.dir === 'rtl' ? 'right' : 'left')) {
        found.push(`text at the ${stands} of ${input.id || input.getAttribute('aria-label')}`);
      }
    }
    // Each browser gives the icon of a button another height, and what is drawn outside that is not shown.
    for (const icon of document.querySelectorAll('mat-icon:has(svg)')) {
      const shown = icon.getBoundingClientRect();
      const drawn = icon.querySelector('svg')!.getBoundingClientRect();
      const cut = Math.max(drawn.bottom - shown.bottom, shown.top - drawn.top);
      if (cut > 1) {
        found.push(
          `${cut.toFixed(1)} px cut off the icon ${icon.getAttribute('data-mat-icon-name')}`,
        );
      }
    }
    for (const card of document.querySelectorAll('.card + .card')) {
      const box = getComputedStyle(card.parentElement!);
      if (
        /grid|flex/.test(box.display) &&
        parseFloat(box.rowGap) > 0 &&
        parseFloat(getComputedStyle(card).marginBlockStart) > 0
      ) {
        found.push(`margin and gap above ${name(card)}`);
      }
    }
    // Such as `notifications.keys.parents_invited`: a text that has no translation.
    const key = /^[a-z][A-Za-z]+(\.[A-Za-z][\w-]*){2,}$/;
    const codes = 'code, .mono, [dir=ltr], bdi, input';
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim();
      if (key.test(text) && !texts.currentNode.parentElement!.closest(codes)) {
        found.push(`no text for ${text}`);
      }
    }
    // `app-sentence` takes out the signs around the names of a text. Anywhere else they would be read or drawn as a strange letter.
    const signs = /[\uE000\uE001]/;
    const plain = (text: string) => text.replace(/[\uE000\uE001]/g, '').trim();
    const signed = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (signed.nextNode()) {
      const text = signed.currentNode.textContent!;
      if (signs.test(text)) found.push(`signs of app-sentence in the text «${plain(text)}»`);
    }
    for (const field of document.querySelectorAll<HTMLInputElement>('input, textarea')) {
      if (signs.test(field.value)) found.push(`signs of app-sentence in ${field.id}`);
    }
    for (const attribute of ['aria-label', 'title', 'aria-description', 'alt']) {
      for (const el of document.querySelectorAll(`[${attribute}]`)) {
        const text = el.getAttribute(attribute)!;
        if (signs.test(text)) {
          found.push(`signs of app-sentence in the ${attribute} «${plain(text)}»`);
        }
      }
    }
    if (signs.test(document.title)) found.push('signs of app-sentence in the title of the page');
    // A screen reader reads a text in the voice of its nearest `lang`. What stands alone in the script of the other language, such as
    // the name of a person, says its own. Codes, single letters, and what people wrote in a
    // field for more than a name have no mark.
    const scripts = { ar: /\p{Script=Arabic}/u, en: /\p{Script=Latin}/u };
    const other = root.lang === 'ar' ? 'en' : 'ar';
    const isCode = /^(?=.*\d)\S+$|^[A-Z_.-]+$|^\S+@\S+$|^\{\w+\}\.?$|^\p{L}$/u;
    const inOther = (text: string) =>
      text
        .replace(/[\u2066-\u2069]/g, '')
        .split(/ · |[،,:›()/–]/)
        .map((part) =>
          part
            .split(/\s+/)
            .filter((word) => !isCode.test(word))
            .join(' ')
            .trim(),
        )
        .find((part) => scripts[other].test(part) && !scripts[root.lang as 'ar' | 'en'].test(part));
    const isMarked = (el: Element) => el.closest('[lang]')?.getAttribute('lang') === other;
    const names = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (names.nextNode()) {
      const el = names.currentNode.parentElement!;
      const unspoken = 'script, style, code, .mono, .cdk-visually-hidden, [aria-hidden=true]';
      const foreign = inOther(names.currentNode.textContent!);
      const isProse = !el.closest('bdi') && el.closest('[dir=auto]');
      if (foreign && !isMarked(el) && !isProse && !el.closest(unspoken) && el.checkVisibility()) {
        found.push(`no language for «${foreign}» in ${name(el)}`);
      }
    }
    for (const field of document.querySelectorAll<HTMLInputElement>('input[role=combobox]')) {
      const foreign = inOther(field.value);
      if (foreign && !isMarked(field)) found.push(`no language for «${foreign}» in ${field.id}`);
    }
    // Nobody comes to these from the main menu.
    const hasNoEntry = /^\/(me(\/.*)?|notifications)$/.test(location.pathname);
    const active = document.querySelectorAll('app-sidebar a[aria-current=page]').length;
    if (active !== (hasNoEntry ? 0 : 1)) found.push(`${active} active entries in the main menu`);

    // A code or a number is turned inside its cell. A cell that is turned itself leaves its heading.
    for (const cell of document.querySelectorAll('td, th, dt, dd')) {
      if (getComputedStyle(cell).direction !== root.dir) found.push(`direction of ${name(cell)}`);
    }

    // A date with its time is read from left to right, also between Arabic words.
    const box = (text: Node, from: number, to: number) => {
      const range = document.createRange();
      range.setStart(text, from);
      range.setEnd(text, to);
      return range.getBoundingClientRect();
    };
    const moments = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (moments.nextNode()) {
      const text = moments.currentNode;
      for (const at of text.textContent!.matchAll(/(\d{2,4}[/.-]\d\d[/.-]\d{2,4}) (\d\d:\d\d)/g)) {
        const end = at.index + at[0].length;
        const date = box(text, at.index, at.index + at[1].length);
        const time = box(text, end - at[2].length, end);
        if (Math.abs(date.top - time.top) < 4 && time.left < date.left) {
          found.push(`the time stands before the date: ${name(text.parentElement!)}`);
        }
      }
    }

    /** How many lines this takes. Firefox also gives empty boxes, for the spaces around a text. */
    const linesOf = (range: Range, edge: 'top' | 'bottom') =>
      new Set(
        [...range.getClientRects()]
          .filter(({ width }) => width > 0)
          .map((line) => Math.round(line[edge])),
      ).size;
    // The calendar of a date field is a table of Material's own.
    for (const table of document.querySelectorAll<HTMLTableElement>(
      'table:not(.mat-calendar-table)',
    )) {
      // Who goes from table to table with a screen reader hears this alone.
      const labels = (table.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
      const called = labels.length
        ? labels.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
        : (table.getAttribute('aria-label') ?? table.caption?.textContent ?? '');
      if (!called.trim() || key.test(called.trim())) found.push(`no name for ${name(table)}`);
      const head = table.querySelector('thead th');
      const navy = 'rgb(38, 64, 137)';
      const drawn = (el: Element) => getComputedStyle(el).backgroundColor;
      if (head && drawn(head) !== navy && drawn(head.parentElement!) !== navy) {
        found.push(`another header on ${name(table)}`);
      }
      if (table.offsetWidth > root.clientWidth && !table.matches('.grid-table')) {
        found.push(`cut off: ${name(table)}`);
      }
      const cells = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
      while (cells.nextNode()) {
        const text = cells.currentNode.textContent!.trim();
        const isTime = /^\D{0,3}\d+\D.*\d\d:\d\d/.test(text);
        if (!isTime && (!text || text.length > 12)) continue;
        const range = document.createRange();
        range.selectNodeContents(cells.currentNode);
        if (linesOf(range, 'top') > 1) {
          const what = isTime ? 'a time' : 'a short value';
          found.push(`${what} on two lines: ${name(cells.currentNode.parentElement!)}`);
        }
      }
    }

    // A search box says with its icon what it is. Every other field of a filter bar has its name above it.
    for (const field of document.querySelectorAll('.toolbar mat-form-field')) {
      if (field.querySelector('mat-icon[svgicon=search]')) continue;
      const label = field.closest('.filter')?.querySelector<HTMLElement>('.filter-label');
      const text = label?.innerText.trim() ?? '';
      if (!text || label!.getBoundingClientRect().bottom > field.getBoundingClientRect().top) {
        found.push(`no label above ${name(field)}`);
        continue;
      }
      const input = field.querySelector('input');
      const said = input
        ? input.value || input.placeholder
        : field.querySelector('.mat-mdc-select-value')?.textContent?.trim();
      if (!said || said === text) found.push(`«${text}» does not say what it shows`);
    }

    // The open tab has a line under it, and a tab is as wide as its text. The steps of a form are something else.
    for (const tab of document.querySelectorAll<HTMLElement>(
      'main [role=tab]:not(mat-step-header)',
    )) {
      const text = document.createRange();
      text.selectNodeContents(tab.querySelector('.mdc-tab__text-label') ?? tab);
      const spare = tab.offsetWidth - text.getBoundingClientRect().width;
      if (spare > 34) found.push(`${Math.round(spare)} px to spare in ${name(tab)}`);
      if (tab.getAttribute('aria-selected') !== 'true') continue;
      // Material draws it with an element of its own, and the board of a group as the border of the tab.
      const drawn = tab.querySelector('.mdc-tab-indicator__content');
      const style = getComputedStyle(drawn ?? tab);
      const [width, color] = drawn
        ? [style.borderTopWidth, style.borderTopColor]
        : [style.borderBottomWidth, style.borderBottomColor];
      if (width !== '3px' || color !== 'rgb(38, 64, 137)') {
        found.push(`no navy line of 3 px under ${name(tab)}`);
      }
    }

    for (const part of document.querySelectorAll('mat-paginator *')) {
      const isText = [...part.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      const size = parseFloat(getComputedStyle(part).fontSize);
      if (isText && size < 12) found.push(`${size} px in the paging bar: ${name(part)}`);
    }

    for (const label of document.querySelectorAll(
      'mat-step-header :is(.mat-step-label, .mat-step-text-label)',
    )) {
      // A phone hides the names of the other steps.
      const isShown = label.closest('.mat-step-label')!.clientWidth > 1;
      if (isShown && label.scrollWidth > label.clientWidth + 1)
        found.push(`cut off: ${name(label)}`);
    }

    // A browser keeps room at the right of a number for its arrows, which moves the number away from the start in Arabic.
    for (const input of document.querySelectorAll('input[type=number]')) {
      if (getComputedStyle(input).appearance !== 'textfield') found.push(`arrows in ${input.id}`);
    }

    for (const group of document.querySelectorAll('mat-button-toggle-group')) {
      const options = [...group.querySelectorAll<HTMLElement>('mat-button-toggle')];
      const used = options.reduce((sum, option) => sum + option.offsetWidth, 0);
      const spare = (group as HTMLElement).offsetWidth - used;
      if (spare > 8) found.push(`${spare} px to spare in ${name(group)}`);
    }

    // The content of a page starts 16 px under its header, and a heading at the top of a card is its title.
    const header = document.querySelector('app-page-header');
    const first = header?.nextElementSibling;
    if (header && first?.matches('.card')) {
      const banner = header.firstElementChild!.getBoundingClientRect();
      const gap = first.getBoundingClientRect().top - banner.bottom;
      if (gap > 17) found.push(`${gap} px between the header of the page and ${name(first)}`);
    }
    const h1 = header?.querySelector('h1');
    if (h1) {
      const text = document.createRange();
      text.selectNodeContents(h1);
      const lines = linesOf(text, 'bottom');
      if (lines > 2) found.push(`the title of the page has ${lines} lines`);
    }
    // Beside a menu stand the main actions alone.
    const actions = [...(header?.querySelectorAll('.ph-actions :is(a, button)') ?? [])]
      .filter((action) => action.checkVisibility())
      .map((action) => ({ action, place: action.getBoundingClientRect() }));
    const beside = actions.filter(({ action }) => !action.matches('[aria-haspopup=menu]')).length;
    if (beside < actions.length && beside > 3) found.push(`${beside} buttons beside a menu`);
    // What finds no room in the row goes into the menu "More".
    const below = actions.find(({ place }) => place.top >= actions[0].place.bottom);
    if (below) found.push(`on a second row of the title bar: ${name(below.action)}`);
    // An entry of a menu without an icon would start before the others.
    for (const menu of document.querySelectorAll('[role=menu]')) {
      const starts = [...menu.querySelectorAll('.mat-mdc-menu-item-text')].map((text) => {
        const { left, right } = text.getBoundingClientRect();
        return Math.round(root.dir === 'rtl' ? right : left);
      });
      if (new Set(starts).size > 1) found.push(`not under each other: ${name(menu)}`);
    }
    for (const title of document.querySelectorAll('main .card > :is(h2, h3):first-child')) {
      const { color, fontWeight } = getComputedStyle(title);
      if (color !== 'rgb(27, 47, 107)' || fontWeight !== '700') {
        found.push(`does not look like the title of a card: ${name(title)}`);
      }
    }

    // The words of a text in the other direction, such as a number in Arabic, still stand at the start of their line.
    for (const text of document.querySelectorAll(
      'main :is([dir], bdi), mat-dialog-container [dir]',
    )) {
      const words = [...text.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim());
      const { display, textAlign, direction } = getComputedStyle(text);
      if (!words || display.startsWith('inline') || !text.clientWidth || textAlign === 'center')
        continue;
      if (textAlign === 'start' && direction !== root.dir)
        found.push(`at the far side of its line: ${name(text)}`);
    }

    for (const dialog of document.querySelectorAll('mat-dialog-container')) {
      const title = dialog.querySelector('[mat-dialog-title]');
      const { color, fontWeight } = getComputedStyle(title ?? dialog);
      if (color !== 'rgb(27, 47, 107)' || fontWeight !== '700') {
        found.push('the title of the dialog does not look like a title');
      }
      const words = title && document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
      while (words?.nextNode() && !words.currentNode.textContent!.trim());
      if (title && words) {
        const at = words.currentNode.textContent!.search(/\S/);
        const first = box(words.currentNode, at, at + 1);
        const line = title.getBoundingClientRect();
        const indent = root.dir === 'rtl' ? line.right - first.right : first.left - line.left;
        // The padding of a dialog is 24 px. A letter can stand a little in from its place.
        if (indent > 26) found.push(`the title of the dialog is ${Math.round(indent)} px in`);
      }
      for (const field of dialog.querySelectorAll('app-form-field + app-form-field')) {
        const above = field.previousElementSibling!.querySelector('.field')!;
        const gap =
          field.querySelector('.field')!.getBoundingClientRect().top -
          above.getBoundingClientRect().bottom;
        // Fields beside each other overlap in height.
        if (gap > -1 && gap < 12) found.push(`${gap} px above ${name(field)}`);
      }
      const fields = [...dialog.querySelectorAll('app-form-field .field')];
      for (const button of dialog.querySelectorAll('button')) {
        const { top, left, right } = button.getBoundingClientRect();
        const touches = fields.some((field) => {
          const above = field.getBoundingClientRect();
          const gap = top - above.bottom;
          return left < above.right && right > above.left && gap > -1 && gap < 8;
        });
        if (touches) found.push(`right under a field: ${name(button)}`);
      }
    }
    return found;
  });
}

/** Every fault of these pages, each with the address of its page. */
export async function faultsOf(page: Page, paths: readonly string[]): Promise<string[]> {
  const wrong: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    // What the page still reads comes in now. A page that keeps a connection open never gets idle.
    await page.waitForLoadState('networkidle', { timeout: 2_000 }).catch(() => undefined);
    await expect(page.locator('main :is(mat-progress-bar, app-skeleton)'), path).toHaveCount(0);
    // Some lead on to a page below them, and none to a refusal.
    const { pathname, search } = new URL(page.url());
    if (!(pathname + search).startsWith(path)) wrong.push(`${path}: leads to ${pathname + search}`);
    wrong.push(...(await faults(page)).map((fault) => `${path}: ${fault}`));
  }
  return wrong;
}
