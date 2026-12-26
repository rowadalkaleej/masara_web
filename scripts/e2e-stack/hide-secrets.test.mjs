import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hideSecrets } from './hide-secrets.mjs';

const shown = (text, known = []) => hideSecrets(text, known);

test('hides each secret that the run knows, everywhere in the text', () => {
  assert.equal(shown('a one b two c one', ['one', 'two']), 'a *** b *** c ***');
});

test('hides the token of a request, and keeps the rest of the call log', () => {
  assert.equal(
    shown('    - Authorization: Bearer eyJh.eyJz.a_b-c\n    - accept: */*'),
    '    - Authorization: Bearer ***\n    - accept: */*',
  );
});

test('hides the cookies that a request sends and an answer sets', () => {
  assert.equal(shown('    - cookie: masara_rt=abc%2F; b=2'), '    - cookie: ***');
  assert.equal(shown('    - Set-Cookie: masara_rt=abc; HttpOnly'), '    - Set-Cookie: ***');
});

test('hides what a test typed, also with quotes in it', () => {
  assert.equal(shown('\x1b[2m    - fill("pass")"1")\x1b[22m'), '\x1b[2m    - fill("***")\x1b[22m');
});

test('an annotation of GitHub has the whole message on one line, and keeps the lines after a secret', () => {
  assert.equal(
    shown('::error::%0A - Authorization: Bearer abc.d%0A - cookie: a=1%0A - fill("pass")%0A - end'),
    '::error::%0A - Authorization: Bearer ***%0A - cookie: ***%0A - fill("***")%0A - end',
  );
});

test('leaves the code of a test and its name alone', () => {
  const text =
    "> 24 |   await page.locator('#password').fill(password);\n  ✘ 3 a cookie of another tab";
  assert.equal(shown(text), text);
});
