import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * Serves the built web app in `folder` on a free port, and forwards /api to the API, so that the browser talks to one
 * origin. The API has to know this address when it starts, so its own is given later, with `forwardTo`.
 */
export async function serveWeb(folder) {
  let api;
  const listener = (req, res) => {
    if (!/^\/api(?=[/?]|$)/.test(req.url)) return sendFile(folder, req, res);
    if (!api) return res.writeHead(502).end();
    forward(api, req, res);
  };

  const servers = await listenOnLocalhost(listener);
  return {
    address: `http://localhost:${servers[0].address().port}`,
    forwardTo: (address) => (api = address),
    close: () => {
      for (const server of servers) {
        server.close();
        server.closeAllConnections();
      }
    },
  };
}

/** A browser may take localhost for 127.0.0.1 or for ::1, and waits before it tries the other one. */
async function listenOnLocalhost(listener) {
  for (;;) {
    const first = await listen(listener, 0, '127.0.0.1');
    try {
      return [first, await listen(listener, first.address().port, '::1')];
    } catch (error) {
      if (error.code !== 'EADDRINUSE') return [first];
      first.close();
    }
  }
}

function listen(listener, port, host) {
  const server = createServer(listener);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

async function sendFile(folder, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();

  let path;
  try {
    path = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return res.writeHead(400).end();
  }
  if (path.includes('\0')) return res.writeHead(400).end();

  const root = resolve(folder);
  let file = join(root, path);
  if (file !== root && !file.startsWith(root + sep)) return res.writeHead(404).end();
  if (!(await isFile(file))) {
    if (extname(file)) return res.writeHead(404).end();
    file = join(root, 'index.html');
  }
  // The browser may have left while the file was looked up.
  if (res.destroyed) return;

  const type = CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type });
  if (req.method === 'HEAD') return res.end();
  pipeline(createReadStream(file), res, () => {});
}

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * Safari keeps no Secure cookie from http://localhost, which the other browsers trust, so each new page would sign the person out.
 * It gets its cookies without that word.
 */
function headersFor(userAgent = '', rawHeaders) {
  const isSafari = userAgent.includes('AppleWebKit') && !userAgent.includes('Chrome');
  if (!isSafari) return rawHeaders;
  // Names and values take turns in this list.
  return rawHeaders.map((text, index) =>
    index % 2 && rawHeaders[index - 1].toLowerCase() === 'set-cookie'
      ? text.replace(/; *secure(?=;|$)/i, '')
      : text,
  );
}

function forward(api, req, res) {
  const { hostname, port } = new URL(api);
  const { method, url: path, headers } = req;

  const upstream = request({ hostname, port, method, path, headers }, (answer) => {
    if (res.destroyed) return answer.destroy();
    const answered = headersFor(headers['user-agent'], answer.rawHeaders);
    res.writeHead(answer.statusCode, answer.statusMessage, answered);
    // Node keeps the headers back until the first part of the body, which a live connection sends much later.
    res.flushHeaders();
    pipeline(answer, res, () => {});
  });
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(502).end();
  });
  res.on('close', () => {
    if (!res.writableFinished) upstream.destroy();
  });
  req.pipe(upstream);
}
