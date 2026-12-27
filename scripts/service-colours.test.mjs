import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The colours of the services on the Class Schedule are read by everybody who plans a week, and jsdom sees none of them.
const styles = readFileSync(join(import.meta.dirname, '../src/styles.scss'), 'utf8');
const token = (name) => {
  const value = styles.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1];
  assert.ok(value, `--${name} is not in styles.scss`);
  return value;
};
const linear = (hex) =>
  [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const luminance = (hex) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};
/** In OKLab, where the distance between two colours is about how different they look. */
const lab = (hex) => {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const distance = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

const services = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
  name: `service-${n}`,
  bg: token(`service-${n}-bg`),
  text: token(`service-${n}-text`),
}));

test('the name of a service can be read on its colour', () => {
  for (const { name, bg, text } of services) {
    const found = contrast(bg, text);
    assert.ok(found >= 4.5, `${name} has ${found.toFixed(2)}:1`);
  }
});

test('no two services look the same, and none looks like a status', () => {
  const statuses = ['success', 'danger', 'warning', 'info', 'neutral'].map((name) => ({
    name,
    bg: token(`color-${name}-soft`),
  }));
  const gold = { name: 'gold', bg: token('color-gold-soft') };
  for (const [at, one] of services.entries()) {
    for (const other of [...services.slice(at + 1), ...statuses, gold]) {
      const found = distance(one.bg, other.bg);
      assert.ok(found >= 0.03, `${one.name} is ${found.toFixed(3)} from ${other.name}`);
    }
  }
});
