// Temporary. Opens the main pages with a real screen reader and writes down what it says.
// node run.mjs <none|nvda|voiceover> [ar,en] [part of the names of the scenarios]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from '@playwright/test';
import { serveWeb } from '../e2e-stack/web-server.mjs';
import { startApi } from './api.mjs';
import { NoReader, Nvda, VoiceOver } from './readers.mjs';

const [kind = 'none', languages = 'ar,en', only = ''] = process.argv.slice(2);
const sr = { none: () => new NoReader(), nvda: () => new Nvda(), voiceover: () => new VoiceOver() }[kind]();
const TEXT = {
  ar: { students: 'الطلاب', edit: /^تعديل بيانات ولي الأمر|^تعديل/, more: 'المزيد', family: 'الأسرة' },
  en: { students: 'Students', edit: /^Edit/, more: 'More', family: 'Family' },
};
const ms = (n) => new Promise((r) => setTimeout(r, n));
const OUT = 'screen-reader-words';
mkdirSync(OUT, { recursive: true });

const api = await startApi();
const web = await serveWeb('dist/masara-web/browser');
web.forwardTo(api.address);
// For NVDA a window without tabs: the keys of the computer go to the page, and not to the buttons of the browser.
const context =
  kind === 'nvda'
    ? await chromium.launchPersistentContext('', {
        ...{ headless: false, channel: 'chrome', baseURL: web.address, viewport: null },
        args: [`--app=${web.address}/favicon.ico`, '--window-size=1400,950', '--window-position=0,0'],
      })
    : await (kind === 'voiceover' ? webkit.launch({ headless: false }) : chromium.launch()).then((b) =>
        b.newContext({ baseURL: web.address, viewport: { width: 1280, height: 800 } }),
      );
const all = [];

/** What has the focus, as the page has it. */
const focused = (page) =>
  page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return 'body';
    const say = ['role', 'aria-label', 'aria-disabled', 'aria-invalid', 'aria-describedby', 'aria-expanded', 'aria-selected', 'id']
      .map((a) => e.getAttribute(a) && `${a}="${e.getAttribute(a)}"`)
      .filter(Boolean)
      .join(' ');
    return `<${e.localName} ${say}> ${(e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)}`;
  });

async function scenario(context, language, name, body) {
  if (only && !only.split(',').some((part) => name.includes(part))) return;
  const page = context.pages()[0];
  const log = { language, scenario: name, steps: [] };
  all.push(log);
  console.log(`\n### ${language} · ${name}`);
  const step = async (title, action, { quiet, max } = {}) => {
    const mark = sr.timeline.length;
    const from = Date.now();
    let error;
    try {
      await action();
    } catch (e) {
      error = String(e).split('\n')[0];
    }
    if (kind !== 'none') await sr.settle(quiet, max);
    else await ms(700);
    const heard = sr.timeline.slice(mark).map(({ t, text, lang }) => ({ ms: t - from, text, lang }));
    const focus = await focused(page).catch(() => '?');
    log.steps.push({ step: title, heard, focus, error });
    console.log(`- ${title}${error ? `  !! ${error}` : ''}`);
    for (const { ms: at, text, lang } of heard) console.log(`    ${at} ms${lang ? ` [${lang}]` : ''} «${text}»`);
    console.log(`    focus: ${focus}`);
    return !error;
  };
  /** Goes on with the arrows of the screen reader. */
  const read = async (title, count) => {
    for (let i = 1; i <= count; i++) await step(`${title} ${i}`, () => sr.next(), { quiet: 500, max: 3000 });
  };
  await body({ page, step, read, t: TEXT[language] });
}

const SCENARIOS = {
  // To compare with: a page of nothing but this, so that what is not read here is not the fault of the app.
  // To compare with: a page of nothing but this, so that what is not read here is not the fault of the app.
  'an alert alone': async ({ page, step }) => {
    await page.evaluate(() => {
      document.head.innerHTML = '<title>Alone</title>';
      document.body.innerHTML = '<main><button id="a">Press</button><p id="d" hidden>Loading</p><div id="here"></div></main>';
      window.add = (text) => {
        const e = document.createElement('div');
        e.setAttribute('role', 'alert');
        e.textContent = text;
        document.getElementById('here').replaceChildren(e);
      };
    });
    const button = page.locator('#a');
    await step('the button', () => button.focus());
    for (const ms of [0, 50, 100, 200, 300]) {
      await page.evaluate((ms) => (document.getElementById('a').onclick = () => (ms ? setTimeout(() => window.add(`After ${ms}`), ms) : window.add(`After ${ms}`))), ms);
      await step(`an alert after ${ms} ms`, () => sr.press('Enter'), { quiet: 3000, max: 9000 });
    }
    await page.evaluate(() => {
      const a = document.getElementById('a');
      a.onclick = () => {
        a.setAttribute('aria-disabled', 'true');
        a.setAttribute('aria-describedby', 'd');
        setTimeout(() => {
          a.removeAttribute('aria-disabled');
          a.removeAttribute('aria-describedby');
          window.add('After waiting');
        }, 300);
      };
    });
    await step('an alert after 300 ms, of a button that waits', () => sr.press('Enter'), { quiet: 3000, max: 9000 });
  },
  'alerts of the app': async ({ page, step, t }) => {
    for (const delay of [150, 400, 1500]) {
      api.signedIn = false;
      api.delay = 150;
      await page.goto('/auth/sign-in');
      await page.locator('#password').waitFor();
      api.delay = delay;
      await page.locator('#email').fill('sara@example.test');
      await page.locator('#password').fill('wrong');
      await page.locator('button[type=submit]').focus();
      await sr.settle();
      await step(`a wrong password, answered after ${delay} ms`, () => sr.press('Enter'), { quiet: 3500, max: 12000 });
    }
    api.signedIn = true;
    api.delay = 150;
    await page.goto('/students/st1');
    const more = page.locator('app-page-header button').last();
    await more.waitFor();
    api.delay = 2000;
    await more.focus();
    await sr.press('Enter');
    await sr.settle();
    await sr.press('Enter');
    await sr.settle();
    await sr.press('ArrowDown');
    await sr.settle();
    await step('a status that is refused after 2000 ms', () => sr.press('Enter'), { quiet: 4500, max: 14000 });
    api.delay = 150;
  },
  'sign in': async ({ page, step, read }) => {
    api.signedIn = false;
    await step('the page opens', async () => {
      await page.goto('/auth/sign-in');
      await page.locator('#password').waitFor();
    });
    await step('the title', () => page.locator('h1').focus());
    await read('goes on', 6);
    await step('the field of the email', () => page.locator('#email').focus());
    await step('the button without an email or password', async () => {
      await page.locator('button[type=submit]').focus();
      await sr.settle();
      await sr.press('Enter');
    });
    await step('back to the field of the email', () => page.locator('#email').focus());
    await page.locator('#email').fill('sara@example.test');
    await step('the field of the password', () => page.locator('#password').focus());
    await page.locator('#password').fill('wrong');
    await step('the button', () => page.locator('button[type=submit]').focus());
    await step('a wrong password is sent', () => sr.press('Enter'), { quiet: 2500 });
    await step('back to the field of the password', () => page.locator('#password').focus());
    await page.locator('#password').fill('right');
    await step('the button once more', () => page.locator('button[type=submit]').focus());
    await step('the right password is sent', () => sr.press('Enter'), { quiet: 2500 });
    api.signedIn = true;
  },
  'home and menu': async ({ page, step, read, t }) => {
    await step('the page opens', async () => {
      await page.goto('/home');
      await page.locator('main h1').waitFor();
    });
    await step('the title', () => page.locator('main h1').focus());
    await read('goes on', 24);
    const link = page.locator('app-sidebar').getByRole('link', { name: t.students }).first();
    await step('the link in the menu', () => link.focus());
    await step('the link is chosen', () => sr.press('Enter'), { quiet: 2500 });
  },
  'list with filters': async ({ page, step, read }) => {
    await page.goto('/students');
    await page.getByRole('row').nth(3).waitFor();
    await step('the title', () => page.locator('main h1').focus());
    await step('the search', () => page.locator('.toolbar input').first().focus());
    const status = page.locator('.toolbar mat-select').first();
    await step('the filter of the status', () => status.focus());
    await step('the filter of the year', () => page.locator('.toolbar mat-select').nth(1).focus());
    await step('the filter of the grade', () => page.locator('#filter-grade').focus());
    await status.focus();
    await step('the filter opens', () => sr.press('Enter'));
    await step('arrow down', () => sr.press('ArrowDown'));
    await step('arrow down', () => sr.press('ArrowDown'));
    const release = api.hold('GET', /\/v1\/students$/);
    await step('an entry is chosen, and the list is read', () => sr.press('Enter'), { quiet: 2500 });
    await step('the list is there', release, { quiet: 2500 });
    await step('the first name of the table', () => page.locator('table a').first().focus());
    await read('goes on in the table', 8);
    await step('the next table by its key', async () => {
      await page.locator('main h1').focus();
      await sr.settle();
      await sr.nextTable();
    });
    await step('the next column', () => sr.nextColumn());
    await step('the next row', () => sr.nextRow());
    await page.goto('/students');
    await page.getByRole('row').nth(3).waitFor();
    await step('rows per page', () => page.locator('mat-paginator mat-select').focus());
    await sr.browse?.();
    await read('goes on in the paging bar', 5);
    await step('the button to the next page', () => page.locator('.mat-mdc-paginator-navigation-next').focus());
    await step('the next page', () => sr.press('Enter'), { quiet: 2500 });
  },
  'sorting a list': async ({ page, step }) => {
    await page.goto('/identity/users');
    await page.getByRole('row').nth(2).waitFor();
    await step('the header that sorts', () => page.locator('th [role=button], th .mat-sort-header-container').first().focus());
    await step('it sorts', () => sr.press('Enter'), { quiet: 2500 });
  },
  'student file': async ({ page, step, read }) => {
    const release = api.hold('GET', /\/students\/st1$/);
    await page.goto('/students');
    await page.locator('table a').first().waitFor();
    await page.locator('table a').first().focus();
    await sr.settle();
    await step('the file opens, and is read', () => sr.press('Enter'), { quiet: 2500 });
    await step('the file is there', release, { quiet: 2500 });
    await read('goes on after the title', 12);
    await step('the first tab', () => page.getByRole('tab').first().focus());
    await sr.browse?.();
    await read('goes on in the tab', 26);
    await step('the first tab', () => page.getByRole('tab').first().focus());
    await step('arrow left', () => sr.press('ArrowLeft'));
    await step('arrow right', () => sr.press('ArrowRight'));
  },
  'guardian and dialog': async ({ page, step, read, t }) => {
    await page.goto('/students/st1');
    await page.getByRole('tab', { name: t.family, exact: true }).click();
    const edit = page.locator('app-file-family li.row button').first();
    await edit.waitFor();
    await step('the title of the card', () => page.locator('app-file-family h2').first().focus());
    await read('goes on', 9);
    await step('"Edit" of the first', () => edit.focus());
    await step('"Edit" of the second', () => page.locator('app-file-family li.row').nth(1).locator('button').first().focus());
    await edit.focus();
    await sr.settle();
    await step('the dialog opens', () => sr.press('Enter'), { quiet: 2500 });
    await read('goes on in the dialog', 4);
    const date = page.locator('#parent-idIssueDate');
    await step('the field of a date', () => date.focus());
    await step('a wrong date, and the field is left', async () => {
      await date.fill('45/45/2026');
      await page.locator('#parent-nationalId').focus();
    }, { quiet: 2500 });
    await step('back to the field', () => date.focus());
    await date.fill('15/03/2020');
    await step('the button of the calendar', () => page.locator('app-date-field button').first().focus());
    await step('the calendar opens', () => sr.press('Enter'), { quiet: 2500 });
    await sr.type?.();
    await step('arrow left', () => sr.press('ArrowLeft'));
    await step('arrow right', () => sr.press('ArrowRight'));
    await step('arrow down', () => sr.press('ArrowDown'));
    await step('the next month', () => sr.press('PageDown'), { quiet: 2000 });
    await step('the button of the month', () => page.locator('app-calendar-header button').nth(0).focus());
    await step('the button to the month before', () => page.locator('app-calendar-header button').nth(1).focus());
    await step('it is pressed', () => sr.press('Enter'), { quiet: 2000 });
    await step('the button to the next month', () => page.locator('app-calendar-header button').nth(2).focus());
    await step('years', async () => {
      await page.locator('app-calendar-header button').nth(0).focus();
      await sr.settle();
      await sr.press('Enter');
    }, { quiet: 2000 });
    await step('the calendar closes', () => sr.press('Escape'), { quiet: 2000 });
    await step('"Cancel" of the dialog', async () => {
      await page.locator('mat-dialog-actions button').first().focus();
      await sr.settle();
      await sr.press('Enter');
    }, { quiet: 2500 });
  },
  'after a save': async ({ page, step, t }) => {
    await page.goto('/students/st1');
    await page.getByRole('tab', { name: t.family, exact: true }).click();
    const edit = page.locator('app-file-family li.row button').first();
    await edit.waitFor();
    await edit.focus();
    await sr.press('Enter');
    await page.locator('mat-dialog-actions button').last().waitFor();
    await sr.settle(1500);
    await page.locator('mat-dialog-actions button').last().focus();
    await sr.settle();
    const release = api.hold('GET', /\/(parents|st1)$/);
    await step('the dialog is saved', () => sr.press('Enter'), { quiet: 3500, max: 12000 });
    await step('where the focus is', () => sr.where());
    await step('"Edit" is pressed while it waits', () => sr.press('Enter'));
    await step('the list is there', release, { quiet: 2000 });
    await step('where the focus is', () => sr.where());
  },
  'menus and an error': async ({ page, step, t }) => {
    await page.goto('/students/st1');
    const more = page.locator('app-page-header button').last();
    await more.waitFor();
    await step('the button of the menu', () => more.focus());
    await step('the menu opens', () => sr.press('Enter'));
    await step('arrow down', () => sr.press('ArrowDown'));
    await step('arrow up', () => sr.press('ArrowUp'));
    await step('the menu in it opens', () => sr.press('Enter'));
    await step('arrow down', () => sr.press('ArrowDown'));
    await step('a status that is refused', () => sr.press('Enter'), { quiet: 3500, max: 12000 });
    await step('the menu of the user', () => page.locator('app-header button.user').focus());
    await step('it opens', () => sr.press('Enter'));
    await step('arrow down', () => sr.press('ArrowDown'));
    await step('it closes', () => sr.press('Escape'));
    await step('the bell', () => page.locator('app-notification-bell button').focus());
    await step('the branches', () => page.locator('app-branch-switcher button').focus());
  },
  'language': async ({ page, step, read }) => {
    await page.goto('/students/st1');
    await page.locator('main h1').waitFor();
    await step('the button of the language', () => page.locator('button.lang').focus());
    await step('the other language', () => sr.press('Enter'), { quiet: 2500 });
    await step('the title', () => page.locator('main h1').focus());
    await read('goes on', 6);
    console.log('    html:', await page.evaluate(() => `${document.documentElement.lang} ${document.documentElement.dir}`));
  },
};

let failure;
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('data:text/html,<title>Start</title><h1>Start</h1><button>One</button><button>Two</button>');
  await sr.start(page, kind === 'voiceover' ? 'org.webkit.Playwright' : 'Google Chrome');
  console.log(`${sr.name} ${sr.version ?? ''} ${sr.settings ?? ''} · ${await page.evaluate(() => navigator.userAgent)}`);
  for (const language of languages.split(',')) {
    for (const [name, body] of Object.entries(SCENARIOS)) {
      // One window for all, so that it keeps the focus of the computer. The app starts anew.
      await page.goto(`${web.address}/favicon.ico`);
      await page.evaluate((lang) => {
        localStorage.clear();
        localStorage.setItem('masara.lang', lang);
      }, language);
      api.signedIn = true;
      for (const hold of api.holds) hold.release?.();
      api.holds = [];
      try {
        await scenario(context, language, name, body);
      } catch (error) {
        console.log(`!! ${language} · ${name}: ${String(error).split('\n').slice(0, 4).join(' ')}`);
        await page.screenshot({ path: `${OUT}/${kind}-${language}-${name.replaceAll(' ', '-')}.png` }).catch(() => {});
      }
    }
  }
} catch (error) {
  failure = error;
  console.log('!! the run stopped:', error, error.cause ?? '');
  console.log('heard so far:', JSON.stringify(sr.timeline));
  await context.pages()[0]?.screenshot({ path: `${OUT}/stopped.png` }).catch(() => {});
} finally {
  writeFileSync(`${OUT}/${kind}.json`, JSON.stringify(all, null, 1));
  console.log('calls without an answer:', [...api.unknown]);
  await sr.stop().catch((e) => console.log(String(e)));
  await context.close();
  web.close();
  api.close();
  process.exit(failure ? 1 : 0);
}
