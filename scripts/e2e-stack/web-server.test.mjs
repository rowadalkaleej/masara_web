import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { serveWeb } from './web-server.mjs';

let temp;
let api;
let web;

/** What the API does with a request; each test that needs it sets its own. */
let answer;

before(async () => {
  temp = await mkdtemp(join(tmpdir(), 'web-server-test-'));
  await mkdir(join(temp, 'web', 'icons'), { recursive: true });
  await writeFile(join(temp, 'web', 'index.html'), '<h1>Masara</h1>');
  await writeFile(join(temp, 'web', 'main.js'), 'start();');
  await writeFile(join(temp, 'web', 'icons', 'مرحبا home.svg'), '<svg/>');
  await writeFile(join(temp, 'secret.txt'), 'secret');

  api = createServer((req, res) => answer(req, res));
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  web = await serveWeb(join(temp, 'web'));
  web.forwardTo(`http://127.0.0.1:${api.address().port}`);
});

after(async () => {
  web.close();
  api.close();
  api.closeAllConnections();
  await rm(temp, { recursive: true });
});

/** Sends the path as it is written: `fetch` would resolve `..` before it leaves. */
function getRaw(path) {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(web.address);
    request({ hostname, port, path }, async (res) => {
      let body = '';
      for await (const chunk of res) body += chunk;
      resolve({ status: res.statusCode, body });
    })
      .on('error', reject)
      .end();
  });
}

test('the address is on localhost, where a browser keeps the Secure refresh cookie', () => {
  assert.match(web.address, /^http:\/\/localhost:\d+$/);
});

test('it answers on both addresses that localhost may stand for', async (t) => {
  const { port } = new URL(web.address);
  assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
  try {
    assert.equal((await fetch(`http://[::1]:${port}/`)).status, 200);
  } catch (error) {
    if (!['EADDRNOTAVAIL', 'ENETUNREACH'].includes(error.cause?.code)) throw error;
    t.diagnostic('This computer has no IPv6.');
  }
});

test('a file comes with its content type', async () => {
  const script = await fetch(`${web.address}/main.js?v=1`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.equal(await script.text(), 'start();');

  const icon = await fetch(`${web.address}/icons/مرحبا home.svg`);
  assert.equal(icon.status, 200);
  assert.equal(icon.headers.get('content-type'), 'image/svg+xml');
});

test('a path of the app, which is no file, gets index.html', async () => {
  for (const path of ['/', '/students/new', '/icons', '/apiary', '/auth/sign-in?returnUrl=/a.b']) {
    const response = await fetch(web.address + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /^text\/html/, path);
    assert.equal(await response.text(), '<h1>Masara</h1>', path);
  }
});

test('a missing asset is a 404 and not index.html', async () => {
  assert.equal((await fetch(`${web.address}/chunk-OLD.js`)).status, 404);
  assert.equal((await fetch(`${web.address}/i18n/none/ar.json`)).status, 404);
});

test('only GET and HEAD reach the files', async () => {
  assert.equal((await fetch(`${web.address}/main.js`, { method: 'POST', body: 'x' })).status, 405);
  const head = await fetch(`${web.address}/main.js`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('no path leaves the web folder', async () => {
  for (const path of [
    '/../secret.txt',
    '/%2e%2e/secret.txt',
    '/icons/../../secret.txt',
    '/..%2fsecret.txt',
    '/..%5csecret.txt',
    '/..\\secret.txt',
    `/${encodeURI(join(temp, 'secret.txt'))}`,
    `//${encodeURI(join(temp, 'secret.txt'))}`,
  ]) {
    const { status, body } = await getRaw(path);
    assert.equal(status, 404, path);
    assert.equal(body, '', path);
  }
});

test('a path that cannot be read is a 400', async () => {
  assert.equal((await getRaw('/%')).status, 400);
  assert.equal((await getRaw('/%00')).status, 400);
});

test('a request for the API keeps its method, path, headers and body, and so does the answer', async () => {
  let seen;
  answer = async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen = { method: req.method, url: req.url, headers: req.headers, body };
    res.writeHead(201, [
      ...['Content-Type', 'application/problem+json'],
      ...['Set-Cookie', 'a=1; Secure', 'Set-Cookie', 'b=2; Secure'],
    ]);
    res.end('{"id":7}');
  };
  const response = await fetch(`${web.address}/api/v1/students/a%2Fb?page=1&q=%D8%B3`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer token', 'X-Branch-Id': 'riyadh' },
    body: '{"name":"سالم"}',
  });

  assert.equal(seen.method, 'PUT');
  assert.equal(seen.url, '/api/v1/students/a%2Fb?page=1&q=%D8%B3');
  assert.equal(seen.headers.authorization, 'Bearer token');
  assert.equal(seen.headers['x-branch-id'], 'riyadh');
  assert.equal(seen.headers.host, new URL(web.address).host);
  assert.equal(seen.body, '{"name":"سالم"}');

  assert.equal(response.status, 201);
  assert.equal(response.headers.get('content-type'), 'application/problem+json');
  assert.deepEqual(response.headers.getSetCookie(), ['a=1; Secure', 'b=2; Secure']);
  assert.equal(await response.text(), '{"id":7}');
});

test('Safari gets the cookies without Secure, which it does not keep from http://localhost', async () => {
  answer = (req, res) => {
    res.writeHead(200, [
      ...['Set-Cookie', 'a=1; path=/api; Secure; SameSite=Strict; HttpOnly'],
      ...['Set-Cookie', 'b=2; secure'],
    ]);
    res.end('{}');
  };
  const cookiesOf = async (browser) => {
    const headers = { 'User-Agent': `Mozilla/5.0 (Macintosh) ${browser}` };
    return (await fetch(`${web.address}/api/v1/me`, { headers })).headers.getSetCookie();
  };
  assert.deepEqual(await cookiesOf('AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15'), [
    'a=1; path=/api; SameSite=Strict; HttpOnly',
    'b=2',
  ]);
  const asSent = ['a=1; path=/api; Secure; SameSite=Strict; HttpOnly', 'b=2; secure'];
  assert.deepEqual(
    await cookiesOf('AppleWebKit/537.36 HeadlessChrome/153.0 Safari/537.36'),
    asSent,
  );
  assert.deepEqual(await cookiesOf('Gecko/20100101 Firefox/155.0'), asSent);
});

test('an answer that stays open arrives piece by piece', async () => {
  let stream;
  answer = (req, res) => {
    stream = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.flushHeaders();
  };
  const response = await fetch(`${web.address}/api/v1/live`);
  assert.equal(response.headers.get('content-type'), 'text/event-stream');

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  stream.write('data: one\n\n');
  assert.equal((await reader.read()).value, 'data: one\n\n');
  stream.end('data: two\n\n');
  assert.equal((await reader.read()).value, 'data: two\n\n');
  assert.equal((await reader.read()).done, true);
});

test('when the browser leaves, the request to the API ends too', async () => {
  let closed;
  answer = (req, res) => {
    closed = new Promise((resolve) => res.on('close', resolve));
    res.writeHead(200);
    res.flushHeaders();
  };
  const leave = new AbortController();
  await fetch(`${web.address}/api/v1/live`, { signal: leave.signal });
  leave.abort();
  await closed;
});

test('browsers that leave right after they asked do not end the server', async () => {
  answer = (req, res) => res.end('{}');
  const { port } = new URL(web.address);
  const leave = (path) =>
    new Promise((resolve) => {
      const socket = connect(port, '127.0.0.1', () => {
        socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\n\r\n`, () => socket.destroy());
      });
      socket.on('close', resolve);
    });
  for (let i = 0; i < 100; i++) await Promise.all([leave('/main.js'), leave('/api/v1/students')]);

  assert.equal((await fetch(`${web.address}/main.js`)).status, 200);
  assert.equal((await fetch(`${web.address}/api/v1/students`)).status, 200);
});

test('without an API the answer is 502', async () => {
  const unused = createServer();
  await new Promise((resolve) => unused.listen(0, '127.0.0.1', resolve));
  const { port } = unused.address();
  await new Promise((resolve) => unused.close(resolve));

  const alone = await serveWeb(join(temp, 'web'));
  const ask = () => fetch(`${alone.address}/api/v1/students`, { method: 'POST', body: '{}' });
  try {
    assert.equal((await ask()).status, 502, 'before it knows the API');
    alone.forwardTo(`http://127.0.0.1:${port}`);
    assert.equal((await ask()).status, 502, 'when the API is down');
  } finally {
    alone.close();
  }
});
