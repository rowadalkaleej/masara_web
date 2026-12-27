import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

// It reads installed packages, so it is no part of `test:scripts`, which also runs where nothing is installed.
// An icon is loaded by its name, and one without a file is an empty place on the page that no other test sees.
const ROOT = join(import.meta.dirname, '..');
const ICONS = join(ROOT, 'node_modules/@material-symbols/svg-400/outlined');
const NAME = /^[a-z0-9]+(_[a-z0-9]+)*$/;

/**
 * The names of icons in a source file: each text in what a template gives to `svgIcon` or `icon`, and each text in code whose
 * property, variable, function or method has "icon" in its name.
 */
function iconsIn(path, text) {
  const found = new Set();
  const add = (name) => NAME.test(name) && found.add(name);
  const inTemplate = (template) => {
    for (const [, name] of template.matchAll(/(?<![\w[-])(?:svgIcon|icon)="([^"{]+)"/g)) add(name);
    for (const [, bound] of template.matchAll(/\[(?:svgIcon|icon)\]="([^"]+)"/g)) {
      // In a condition only the texts that it chooses from are names.
      const chosen = bound.includes('?') ? bound.slice(bound.indexOf('?')) : bound;
      for (const [, name] of chosen.matchAll(/'([^']+)'/g)) add(name);
    }
  };
  const texts = (node) => {
    if (ts.isStringLiteral(node)) add(node.text);
    // The other side of a comparison is no name, nor is what a `case` stands for.
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText())) return;
    if (ts.isCaseClause(node)) node.statements.forEach(texts);
    else if (ts.isPropertyAssignment(node)) texts(node.initializer);
    else if (!ts.isTypeNode(node)) ts.forEachChild(node, texts);
  };
  const visit = (node) => {
    const named =
      ts.isPropertyAssignment(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isVariableDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node);
    const value = named && (node.initializer ?? node.body);
    if (value && /icon/i.test(node.name?.getText() ?? '')) texts(value);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (node.text.includes('<')) inTemplate(node.text);
    }
    ts.forEachChild(node, visit);
  };
  if (path.endsWith('.html')) inTemplate(text);
  else visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true));
  return [...found];
}

test('finds the names in templates and in code', () => {
  const source = `
    const ICONS: Record<string, string> = { late: 'schedule' };
    const item = { labelKey: 'home', icon: 'dashboard' };
    class A {
      iconOf(kind: string) { return kind === 'no_name' ? 'event' : 'inbox'; }
      template = \`<mat-icon svgIcon="home" /><mat-icon [svgIcon]="open === 'not_this' ? 'expand_less' : 'expand_more'" />\`;
    }`;
  assert.deepEqual(iconsIn('a.ts', source).sort(), [
    'dashboard',
    'event',
    'expand_less',
    'expand_more',
    'home',
    'inbox',
    'schedule',
  ]);
});

test('every icon of the app has a file', () => {
  const app = join(ROOT, 'src/app');
  const missing = [];
  let count = 0;
  for (const name of readdirSync(app, { recursive: true })) {
    if (!/\.(ts|html)$/.test(name) || /\.spec\.ts$/.test(name)) continue;
    const path = join(app, name);
    for (const icon of iconsIn(path, readFileSync(path, 'utf8'))) {
      count++;
      if (!existsSync(join(ICONS, `${icon}.svg`))) missing.push(`${relative(ROOT, path)}: ${icon}`);
    }
  }
  assert.ok(count > 50, `only ${count} names were found, so the check no longer sees them`);
  assert.deepEqual(missing, []);
});
