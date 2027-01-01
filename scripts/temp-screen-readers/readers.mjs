// Temporary. One interface over NVDA, VoiceOver and, to try the script without a screen reader, nothing at all.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { connect } from 'node:tls';

const require = createRequire(import.meta.url);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Reader {
  timeline = [];
  add(text, lang) {
    if (text) this.timeline.push({ t: Date.now(), text, ...(lang?.length ? { lang } : {}) });
  }
  /** Until nothing was said for `quiet` ms. */
  async settle(quiet = 1300, max = 9000) {
    const from = Date.now();
    for (;;) {
      await wait(60);
      const now = Date.now();
      const last = Math.max(from, this.timeline.at(-1)?.t ?? 0);
      if (now - last > quiet || now - from > max) return;
    }
  }
}

export class NoReader extends Reader {
  name = 'none';
  async start(page) {
    this.page = page;
  }
  async stop() {}
  press = (key) => this.page.keyboard.press(key);
  async next() {}
  async sayAll() {}
  async where() {}
  async nextTable() {}
  async nextColumn() {}
  async nextRow() {}
}

export class Nvda extends Reader {
  name = 'NVDA';
  async start(page, applicationName) {
    const { nvda } = require('@guidepup/guidepup');
    const { navigateNVDAtoWebContent } = require('@guidepup/playwright/lib/navigateNVDAtoWebContent.js');
    this.nvda = nvda;
    await nvda.start({ capture: 'initial' });
    await this.listen();
    await navigateNVDAtoWebContent({ nvda, page, applicationName, capture: 'initial' });
    this.version = nvda.version;
    this.settings = JSON.stringify(nvda.getSettings()?.speech ?? {});
  }
  /** Everything that NVDA says goes through its relay, also between two keys. */
  listen() {
    return new Promise((resolve, reject) => {
      const socket = connect(6837, '127.0.0.1', { rejectUnauthorized: false }, () => {
        socket.write(JSON.stringify({ type: 'join', connection_type: 'master', channel: 'guidepup' }) + '\n');
        socket.write(JSON.stringify({ type: 'protocol_version', version: 2 }) + '\n');
        resolve();
      });
      let rest = '';
      socket.setEncoding('utf8');
      socket.on('error', reject);
      socket.on('data', (data) => {
        const lines = (rest + data).split('\n');
        rest = lines.pop();
        for (const line of lines) {
          let message;
          try {
            message = JSON.parse(line);
          } catch {
            continue;
          }
          if (message.type !== 'speak') continue;
          const lang = [];
          const text = message.sequence
            .map((part) => {
              if (typeof part === 'string') return part.trim();
              if (Array.isArray(part) && part[0] === 'LangChangeCommand') lang.push(part[1]?.lang ?? null);
              return '';
            })
            .filter(Boolean)
            .join(', ');
          this.add(text, lang);
        }
      });
      this.socket = socket;
    });
  }
  /** Escape leaves the focus mode, in which the arrows belong to the page. */
  browse = () => this.command('exitFocusMode');
  /** And this key goes into it, as a person does in a calendar. */
  type = () => this.command('toggleBetweenBrowseAndFocusMode');
  command = (name) => this.nvda.perform(this.nvda.keyboardCommands[name], { capture: false });
  async stop() {
    this.socket?.destroy();
    await this.nvda.stop();
  }
  press = (key) => this.nvda.press(key, { capture: false });
  next = () => this.command('moveToNext');
  sayAll = () => this.command('sayAll');
  where = () => this.command('reportCurrentFocus');
  nextTable = () => this.command('moveToNextTable');
  nextRow = () => this.command('moveToNextRow');
  nextColumn = () => this.command('moveToNextColumn');
}

export class VoiceOver extends Reader {
  name = 'VoiceOver';
  async start(page, applicationId) {
    const { voiceOver } = require('@guidepup/guidepup');
    const { navigateVoiceOverToWebContent } = require('@guidepup/playwright/lib/navigateVoiceOverToWebContent.js');
    this.vo = voiceOver;
    this.page = page;
    await voiceOver.start({ capture: 'initial' });
    await navigateVoiceOverToWebContent({ voiceOver, page, applicationId, capture: 'initial' });
    this.version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim();
    this.listen();
  }
  /** VoiceOver has no log of its own: its last phrase is asked for again and again. The same words twice are noted once. */
  listen() {
    const script = `set p to ""
repeat
  try
    with timeout of 2 seconds
      tell application "VoiceOver" to set q to content of last phrase
    end timeout
    if q is not p then
      set p to q
      log "§" & p
    end if
  end try
  delay 0.03
end repeat`;
    this.child = spawn('/usr/bin/osascript', ['-e', script]);
    let rest = '';
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (data) => {
      const parts = (rest + data).split('\n');
      rest = parts.pop();
      for (const part of parts) this.add(part.replace(/^§/, '').trim());
    });
    this.child.on('exit', (code) => this.add(`(listener ended: ${code})`));
  }
  command = (name) => this.vo.perform(this.vo.keyboardCommands[name], { capture: false });
  async stop() {
    this.child?.kill();
    await this.vo.stop();
  }
  /** By the browser: keys that are sent to the computer do not reach the page every time. */
  press = (key) => this.page.keyboard.press(key);
  next = () => this.command('moveToNext');
  sayAll = () => this.command('readAllText');
  where = () => this.command('describeItemWithKeyboardFocus');
  nextTable = () => this.command('findNextTable');
  nextRow = () => this.command('moveDown');
  nextColumn = () => this.command('moveToNext');
}

