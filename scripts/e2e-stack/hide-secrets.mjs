// What is printed can be public: anybody can read the log of a run in GitHub Actions. When a step fails, Playwright prints
// what it typed and the headers it sent, and those hold passwords and tokens that the API made during the run.

/** Where a line of a call log ends. The github reporter writes a whole message on one line, with %0A for a new one. */
const END = String.raw`(?=\x1b|\r|\n|%0A|$)`;

const HEADERS = new RegExp(String.raw`\b((?:set-)?cookie: ).*?${END}`, 'gi');
const TYPED = new RegExp(String.raw`\bfill\(".*?"\)${END}`, 'g');
const TOKEN = /\b(Bearer )[\w.~+/-]+=*/g;

/** `text` without the secrets in `known`, the tokens and cookies of requests, and what the tests typed. */
export function hideSecrets(text, known) {
  return known
    .reduce((shown, secret) => shown.replaceAll(secret, '***'), text)
    .replace(TOKEN, '$1***')
    .replace(HEADERS, '$1***')
    .replace(TYPED, 'fill("***")');
}
