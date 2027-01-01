import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('android/app/src/main/kotlin/app/pulsrviz/pulsr/Show.kt');
const page = read('src/phone/controls.js');

test('the Android app listens only for what the page tells', () => {
  const heard = [...app.matchAll(/^ {12}"(\w+)" ->/gm)].map(([, part]) => part);
  expect(heard).toContain('ready');
  for (const part of heard) expect(page).toMatch(new RegExp(`tell\\('${part}'|post\\(\\{ ${part}:`));
});

test('the Android app asks the page only for what it can do', () => {
  const asked = [...app.matchAll(/(?:say\("|put\(")(\w+)/g)].map(([, name]) => name);
  expect(asked).toContain('roll');
  const offered = page.slice(page.indexOf('window.phone = {'), page.indexOf('// The rest of the page is up'));
  for (const name of asked) expect(offered).toMatch(new RegExp(`^ {8}${name}(:|\\()`, 'm'));
});
